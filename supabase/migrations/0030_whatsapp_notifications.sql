-- Official WhatsApp Business Platform school-scoped delivery configuration.
create table if not exists public.whatsapp_school_settings (
  school_id uuid primary key references public.schools(id) on delete cascade,
  phone_number_id text not null check (phone_number_id ~ '^[0-9]{5,30}$'),
  business_account_id text not null check (business_account_id ~ '^[0-9]{5,30}$'),
  enabled boolean not null default false,
  configured_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.whatsapp_message_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  event_key text not null check (event_key in ('result_published','exam_reminder','absence_alert')),
  template_name text not null check (template_name ~ '^[a-z0-9_]{3,512}$'),
  language_code text not null default 'en',
  approved boolean not null default false,
  active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(school_id,event_key,language_code)
);
create table if not exists public.whatsapp_parent_consents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  profile_id uuid not null,
  phone_e164 text not null check (phone_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  phone_verified_at timestamptz,
  consent_status text not null check (consent_status in ('opted_in','opted_out')),
  consent_source text not null default 'parent_portal',
  consent_updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key(profile_id,school_id) references public.profiles(id,school_id) on delete cascade,
  unique(school_id,profile_id)
);
create table if not exists public.whatsapp_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  recipient_profile_id uuid not null,
  event_key text not null check (event_key in ('result_published','exam_reminder','absence_alert')),
  event_ref text not null,
  phone_e164 text not null check (phone_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  template_name text not null,
  language_code text not null,
  template_params jsonb not null default '[]'::jsonb check(jsonb_typeof(template_params)='array'),
  status text not null default 'queued' check(status in ('queued','sending','sent','delivered','read','failed','skipped')),
  attempt_count integer not null default 0 check(attempt_count between 0 and 10),
  next_attempt_at timestamptz not null default now(),
  meta_message_id text,
  last_error text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(recipient_profile_id,school_id) references public.profiles(id,school_id) on delete cascade,
  unique(school_id,recipient_profile_id,event_key,event_ref)
);
create index if not exists whatsapp_delivery_due_idx on public.whatsapp_delivery_logs(status,next_attempt_at,created_at);
create index if not exists whatsapp_delivery_school_idx on public.whatsapp_delivery_logs(school_id,created_at desc);
alter table public.whatsapp_school_settings enable row level security;
alter table public.whatsapp_message_templates enable row level security;
alter table public.whatsapp_parent_consents enable row level security;
alter table public.whatsapp_delivery_logs enable row level security;
revoke all on public.whatsapp_school_settings,public.whatsapp_message_templates,public.whatsapp_parent_consents,public.whatsapp_delivery_logs from public,anon,authenticated;
grant all on public.whatsapp_school_settings,public.whatsapp_message_templates,public.whatsapp_parent_consents,public.whatsapp_delivery_logs to service_role;

create or replace function private.enqueue_whatsapp_absence()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare student_name text; attendance_day date;
begin
  if new.status <> 'absent' then return new; end if;
  if tg_op='UPDATE' and old.status='absent' then return new; end if;
  select concat_ws(' ',s.first_name,s.last_name),a.attendance_date into student_name,attendance_day
  from public.students s join public.attendance_sessions a on a.id=new.session_id and a.school_id=new.school_id
  where s.id=new.student_id and s.school_id=new.school_id;
  insert into public.whatsapp_delivery_logs(school_id,recipient_profile_id,event_key,event_ref,phone_e164,template_name,language_code,template_params)
  select new.school_id,c.profile_id,'absence_alert',new.id::text,c.phone_e164,t.template_name,t.language_code,
    jsonb_build_array(coalesce(student_name,'Student'),coalesce(attendance_day::text,current_date::text))
  from public.student_profile_links l
  join public.whatsapp_parent_consents c on c.school_id=l.school_id and c.profile_id=l.profile_id
  join public.whatsapp_message_templates t on t.school_id=l.school_id and t.event_key='absence_alert' and t.active and t.approved
  join public.whatsapp_school_settings w on w.school_id=l.school_id and w.enabled
  where l.school_id=new.school_id and l.student_id=new.student_id and l.relationship='parent'
    and c.consent_status='opted_in' and c.phone_verified_at is not null
  on conflict(school_id,recipient_profile_id,event_key,event_ref) do nothing;
  return new;
end; $fn$;
create or replace function private.enqueue_whatsapp_exam_published()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if new.status <> 'published' or old.status='published' then return new; end if;
  insert into public.whatsapp_delivery_logs(school_id,recipient_profile_id,event_key,event_ref,phone_e164,template_name,language_code,template_params)
  select new.school_id,c.profile_id,'result_published',new.id::text||':'||m.student_id::text,c.phone_e164,t.template_name,t.language_code,
    jsonb_build_array(concat_ws(' ',s.first_name,s.last_name),new.name)
  from public.exam_subjects es
  join public.exam_marks m on m.exam_subject_id=es.id and m.school_id=es.school_id
  join public.students s on s.id=m.student_id and s.school_id=m.school_id
  join public.student_profile_links l on l.student_id=m.student_id and l.school_id=m.school_id and l.relationship='parent'
  join public.whatsapp_parent_consents c on c.profile_id=l.profile_id and c.school_id=l.school_id
  join public.whatsapp_message_templates t on t.school_id=new.school_id and t.event_key='result_published' and t.active and t.approved
  join public.whatsapp_school_settings w on w.school_id=new.school_id and w.enabled
  where es.exam_id=new.id and es.school_id=new.school_id and c.consent_status='opted_in' and c.phone_verified_at is not null
  on conflict(school_id,recipient_profile_id,event_key,event_ref) do nothing;
  return new;
end; $fn$;
drop trigger if exists whatsapp_queue_absence on public.attendance_records;
create trigger whatsapp_queue_absence after insert or update of status on public.attendance_records
for each row execute function private.enqueue_whatsapp_absence();
drop trigger if exists whatsapp_queue_exam_results on public.exams;
create trigger whatsapp_queue_exam_results after update of status on public.exams
for each row execute function private.enqueue_whatsapp_exam_published();
