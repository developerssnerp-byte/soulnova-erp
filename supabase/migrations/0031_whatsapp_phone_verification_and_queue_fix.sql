alter table public.whatsapp_message_templates drop constraint if exists whatsapp_message_templates_event_key_check;
alter table public.whatsapp_message_templates add constraint whatsapp_message_templates_event_key_check
  check(event_key in ('result_published','exam_reminder','absence_alert','phone_verification'));
create table if not exists public.whatsapp_phone_verification_codes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  profile_id uuid not null,
  phone_e164 text not null check(phone_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check(attempts between 0 and 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key(profile_id,school_id) references public.profiles(id,school_id) on delete cascade,
  unique(school_id,profile_id)
);
alter table public.whatsapp_phone_verification_codes enable row level security;
revoke all on public.whatsapp_phone_verification_codes from public,anon,authenticated;
grant all on public.whatsapp_phone_verification_codes to service_role;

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

create or replace function public.enqueue_whatsapp_exam_reminders(p_days integer default 1)
returns integer language plpgsql security definer set search_path = '' as $fn$
declare queued_count integer;
begin
  if p_days < 0 or p_days > 30 then raise exception 'Reminder day window must be between 0 and 30'; end if;
  insert into public.whatsapp_delivery_logs(school_id,recipient_profile_id,event_key,event_ref,phone_e164,template_name,language_code,template_params)
  select es.school_id,c.profile_id,'exam_reminder',es.id::text||':'||e.student_id::text,c.phone_e164,t.template_name,t.language_code,
    jsonb_build_array(concat_ws(' ',s.first_name,s.last_name),ex.name,sub.name,es.exam_date::text)
  from public.exam_subjects es
  join public.exams ex on ex.id=es.exam_id and ex.school_id=es.school_id
  join public.class_subjects cs on cs.id=es.class_subject_id and cs.school_id=es.school_id
  join public.student_enrollments e on e.school_id=cs.school_id and e.class_id=cs.class_id
    and e.academic_year_id=ex.academic_year_id and e.status='enrolled'
  join public.students s on s.id=e.student_id and s.school_id=e.school_id
  join public.student_profile_links l on l.student_id=e.student_id and l.school_id=e.school_id and l.relationship='parent'
  join public.whatsapp_parent_consents c on c.profile_id=l.profile_id and c.school_id=l.school_id
  join public.whatsapp_message_templates t on t.school_id=es.school_id and t.event_key='exam_reminder' and t.active and t.approved
  join public.whatsapp_school_settings w on w.school_id=es.school_id and w.enabled
  join public.subjects sub on sub.id=cs.subject_id and sub.school_id=cs.school_id
  where es.exam_date=current_date+p_days and ex.status not in ('published','cancelled')
    and c.consent_status='opted_in' and c.phone_verified_at is not null
  on conflict(school_id,recipient_profile_id,event_key,event_ref) do nothing;
  get diagnostics queued_count=row_count;
  return queued_count;
end; $fn$;
revoke all on function private.enqueue_whatsapp_absence() from public,anon,authenticated;
revoke all on function public.enqueue_whatsapp_exam_reminders(integer) from public,anon,authenticated;
grant execute on function public.enqueue_whatsapp_exam_reminders(integer) to service_role;
