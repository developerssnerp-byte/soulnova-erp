-- SoulNova official WhatsApp Business Platform foundation.
-- This migration is intentionally staged in Git only. Do not apply until
-- the live migration history has been reconciled and a backup is available.

create table if not exists public.whatsapp_school_integrations (
  school_id uuid primary key references public.schools(id) on delete cascade,
  waba_id text not null,
  phone_number_id text not null unique,
  sender_phone_e164 text not null,
  connection_status text not null default 'pending'
    check (connection_status in ('pending','connected','disabled','error')),
  credentials_ciphertext bytea not null,
  encryption_key_version smallint not null default 1 check (encryption_key_version > 0),
  last_connection_check_at timestamptz,
  last_error_code text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_message_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  event_type text not null check (event_type in ('absence_alert','exam_result','exam_reminder')),
  template_name text not null,
  language_code text not null default 'en',
  approval_status text not null default 'pending'
    check (approval_status in ('pending','approved','rejected','paused')),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint whatsapp_template_unique unique (school_id, event_type, language_code)
);

create table if not exists public.whatsapp_parent_consents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  parent_profile_id uuid not null,
  phone_e164 text not null check (phone_e164 ~ '^[+][1-9][0-9]{7,14}$'),
  consent_status text not null default 'pending'
    check (consent_status in ('pending','opted_in','opted_out')),
  consent_source text,
  consented_at timestamptz,
  verified_at timestamptz,
  opted_out_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint whatsapp_consent_parent_same_school
    foreign key (parent_profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint whatsapp_consent_unique unique (school_id, parent_profile_id),
  constraint whatsapp_consent_optin_requires_verification check (
    consent_status <> 'opted_in' or (consented_at is not null and verified_at is not null)
  )
);

create table if not exists public.whatsapp_message_outbox (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  parent_profile_id uuid not null,
  recipient_phone_e164 text not null check (recipient_phone_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  event_type text not null check (event_type in ('absence_alert','exam_result','exam_reminder')),
  event_key text not null,
  template_name text not null,
  language_code text not null,
  template_variables jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued','sending','sent','delivered','read','failed','cancelled')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error_code text,
  last_error_message text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_outbox_parent_same_school
    foreign key (parent_profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint whatsapp_outbox_event_unique unique (school_id, event_key),
  constraint whatsapp_outbox_provider_id_unique unique (provider_message_id)
);

create index if not exists whatsapp_outbox_due_idx
  on public.whatsapp_message_outbox(next_attempt_at, created_at)
  where status = 'queued';
create index if not exists whatsapp_outbox_school_status_idx
  on public.whatsapp_message_outbox(school_id, status, created_at desc);
create index if not exists whatsapp_consent_school_status_idx
  on public.whatsapp_parent_consents(school_id, consent_status);

create table if not exists public.whatsapp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  provider_event_key text not null,
  provider_message_id text,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint whatsapp_webhook_event_unique unique (school_id, provider_event_key)
);

-- Keep credentials, queue operations, templates and webhook payloads server-only.
alter table public.whatsapp_school_integrations enable row level security;
alter table public.whatsapp_message_templates enable row level security;
alter table public.whatsapp_parent_consents enable row level security;
alter table public.whatsapp_message_outbox enable row level security;
alter table public.whatsapp_webhook_events enable row level security;

revoke all on public.whatsapp_school_integrations,
  public.whatsapp_message_templates,
  public.whatsapp_parent_consents,
  public.whatsapp_message_outbox,
  public.whatsapp_webhook_events from anon, authenticated;
grant all on public.whatsapp_school_integrations,
  public.whatsapp_message_templates,
  public.whatsapp_parent_consents,
  public.whatsapp_message_outbox,
  public.whatsapp_webhook_events to service_role;

-- Parents can read only their own consent state. Admins can inspect consent
-- within their own school. Consent writes go through authenticated server endpoints.
grant select on public.whatsapp_parent_consents to authenticated;
create policy whatsapp_parent_consent_read on public.whatsapp_parent_consents
for select to authenticated using (
  parent_profile_id = (select auth.uid())
  or (
    school_id = public.current_soul_school()
    and public.current_soul_role() in ('school_admin','principal')
  )
);

-- The first absent transition creates one idempotent message per linked,
-- opted-in, verified parent only when the school's sender and approved template
-- are ready. Correcting the record cancels queued alerts; re-marking the same
-- record absent does not generate a second alert.
create or replace function public.enqueue_whatsapp_absence_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_label text;
  school_label text;
  template_row record;
  consent_row record;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'absent' then
      return new;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status = 'absent' and old.status is distinct from 'absent' then
      -- Queue one alert for this attendance record's first absent transition.
      null;
    elsif old.status = 'absent' and new.status <> 'absent' then
      update public.whatsapp_message_outbox
         set status = 'cancelled', updated_at = now()
       where school_id = new.school_id
         and event_key like 'absence:' || new.id::text || ':%'
         and status = 'queued';
      return new;
    else
      return new;
    end if;
  end if;

    select concat_ws(' ', s.first_name, s.last_name), sc.display_name
      into student_label, school_label
    from public.students s
    join public.schools sc on sc.id = s.school_id
    where s.id = new.student_id and s.school_id = new.school_id;

    select t.template_name, t.language_code
      into template_row
    from public.whatsapp_message_templates t
    join public.whatsapp_school_integrations i
      on i.school_id = t.school_id and i.connection_status = 'connected'
    where t.school_id = new.school_id
      and t.event_type = 'absence_alert'
      and t.approval_status = 'approved'
      and t.enabled = true
    limit 1;

    if template_row.template_name is not null then
      for consent_row in
        select c.parent_profile_id, c.phone_e164
        from public.student_profile_links l
        join public.whatsapp_parent_consents c
          on c.parent_profile_id = l.profile_id
         and c.school_id = l.school_id
        where l.student_id = new.student_id
          and l.school_id = new.school_id
          and l.relationship = 'parent'
          and c.consent_status = 'opted_in'
          and c.consented_at is not null
          and c.verified_at is not null
      loop
        insert into public.whatsapp_message_outbox (
          school_id, parent_profile_id, recipient_phone_e164,
          event_type, event_key, template_name, language_code,
          template_variables
        ) values (
          new.school_id, consent_row.parent_profile_id, consent_row.phone_e164,
          'absence_alert',
          'absence:' || new.id::text || ':' || consent_row.parent_profile_id::text,
          template_row.template_name, template_row.language_code,
          jsonb_build_object(
            'student_name', coalesce(student_label, 'Student'),
            'attendance_date', to_char(
              (select attendance_date from public.attendance_sessions
               where id = new.session_id and school_id = new.school_id), 'YYYY-MM-DD'
            ),
            'school_name', coalesce(school_label, 'School')
          )
        )
        on conflict (school_id, event_key) do nothing;
      end loop;
    end if;

  end if;

  return new;
end;
$$;

revoke all on function public.enqueue_whatsapp_absence_alert() from public, anon, authenticated;
drop trigger if exists attendance_whatsapp_absence_enqueue on public.attendance_records;
create trigger attendance_whatsapp_absence_enqueue
after insert or update of status on public.attendance_records
for each row execute function public.enqueue_whatsapp_absence_alert();

comment on table public.whatsapp_school_integrations is
  'Server-only Meta WhatsApp Cloud API integration; credential payload must be AES-256-GCM encrypted by the server before storage and is never browser-readable.';
comment on table public.whatsapp_parent_consents is
  'School-scoped parent WhatsApp consent and phone verification state. Only verified opt-ins may receive business messages.';
comment on table public.whatsapp_message_outbox is
  'Server-only idempotent transactional outbox for official WhatsApp template messages.';
),
  consent_status text not null default 'pending'
    check (consent_status in ('pending','opted_in','opted_out')),
  consent_source text,
  consented_at timestamptz,
  verified_at timestamptz,
  opted_out_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint whatsapp_consent_parent_same_school
    foreign key (parent_profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint whatsapp_consent_unique unique (school_id, parent_profile_id),
  constraint whatsapp_consent_optin_requires_verification check (
    consent_status <> 'opted_in' or (consented_at is not null and verified_at is not null)
  )
);

create table if not exists public.whatsapp_message_outbox (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  parent_profile_id uuid not null,
  recipient_phone_e164 text not null check (recipient_phone_e164 ~ '^[+][1-9][0-9]{7,14}$'),
  event_type text not null check (event_type in ('absence_alert','exam_result','exam_reminder')),
  event_key text not null,
  template_name text not null,
  language_code text not null,
  template_variables jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued','sending','sent','delivered','read','failed','cancelled')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error_code text,
  last_error_message text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_outbox_parent_same_school
    foreign key (parent_profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint whatsapp_outbox_event_unique unique (school_id, event_key),
  constraint whatsapp_outbox_provider_id_unique unique (provider_message_id)
);

create index if not exists whatsapp_outbox_due_idx
  on public.whatsapp_message_outbox(next_attempt_at, created_at)
  where status = 'queued';
create index if not exists whatsapp_outbox_school_status_idx
  on public.whatsapp_message_outbox(school_id, status, created_at desc);
create index if not exists whatsapp_consent_school_status_idx
  on public.whatsapp_parent_consents(school_id, consent_status);

create table if not exists public.whatsapp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  provider_event_key text not null,
  provider_message_id text,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint whatsapp_webhook_event_unique unique (school_id, provider_event_key)
);

-- Keep credentials, queue operations, templates and webhook payloads server-only.
alter table public.whatsapp_school_integrations enable row level security;
alter table public.whatsapp_message_templates enable row level security;
alter table public.whatsapp_parent_consents enable row level security;
alter table public.whatsapp_message_outbox enable row level security;
alter table public.whatsapp_webhook_events enable row level security;

revoke all on public.whatsapp_school_integrations,
  public.whatsapp_message_templates,
  public.whatsapp_parent_consents,
  public.whatsapp_message_outbox,
  public.whatsapp_webhook_events from anon, authenticated;
grant all on public.whatsapp_school_integrations,
  public.whatsapp_message_templates,
  public.whatsapp_parent_consents,
  public.whatsapp_message_outbox,
  public.whatsapp_webhook_events to service_role;

-- Parents can read only their own consent state. Admins can inspect consent
-- within their own school. Consent writes go through authenticated server endpoints.
grant select on public.whatsapp_parent_consents to authenticated;
create policy whatsapp_parent_consent_read on public.whatsapp_parent_consents
for select to authenticated using (
  parent_profile_id = (select auth.uid())
  or (
    school_id = public.current_soul_school()
    and public.current_soul_role() in ('school_admin','principal')
  )
);

-- The first absent transition creates one idempotent message per linked,
-- opted-in, verified parent only when the school's sender and approved template
-- are ready. Correcting the record cancels queued alerts; re-marking the same
-- record absent does not generate a second alert.
create or replace function public.enqueue_whatsapp_absence_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_label text;
  school_label text;
  template_row record;
  consent_row record;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'absent' then
      return new;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status = 'absent' and old.status is distinct from 'absent' then
      -- Queue one alert for this attendance record's first absent transition.
      null;
    elsif old.status = 'absent' and new.status <> 'absent' then
      update public.whatsapp_message_outbox
         set status = 'cancelled', updated_at = now()
       where school_id = new.school_id
         and event_key like 'absence:' || new.id::text || ':%'
         and status = 'queued';
      return new;
    else
      return new;
    end if;
  end if;

    select concat_ws(' ', s.first_name, s.last_name), sc.display_name
      into student_label, school_label
    from public.students s
    join public.schools sc on sc.id = s.school_id
    where s.id = new.student_id and s.school_id = new.school_id;

    select t.template_name, t.language_code
      into template_row
    from public.whatsapp_message_templates t
    join public.whatsapp_school_integrations i
      on i.school_id = t.school_id and i.connection_status = 'connected'
    where t.school_id = new.school_id
      and t.event_type = 'absence_alert'
      and t.approval_status = 'approved'
      and t.enabled = true
    limit 1;

    if template_row.template_name is not null then
      for consent_row in
        select c.parent_profile_id, c.phone_e164
        from public.student_profile_links l
        join public.whatsapp_parent_consents c
          on c.parent_profile_id = l.profile_id
         and c.school_id = l.school_id
        where l.student_id = new.student_id
          and l.school_id = new.school_id
          and l.relationship = 'parent'
          and c.consent_status = 'opted_in'
          and c.consented_at is not null
          and c.verified_at is not null
      loop
        insert into public.whatsapp_message_outbox (
          school_id, parent_profile_id, recipient_phone_e164,
          event_type, event_key, template_name, language_code,
          template_variables
        ) values (
          new.school_id, consent_row.parent_profile_id, consent_row.phone_e164,
          'absence_alert',
          'absence:' || new.id::text || ':' || consent_row.parent_profile_id::text,
          template_row.template_name, template_row.language_code,
          jsonb_build_object(
            'student_name', coalesce(student_label, 'Student'),
            'attendance_date', to_char(
              (select attendance_date from public.attendance_sessions
               where id = new.session_id and school_id = new.school_id), 'YYYY-MM-DD'
            ),
            'school_name', coalesce(school_label, 'School')
          )
        )
        on conflict (school_id, event_key) do nothing;
      end loop;
    end if;

  end if;

  return new;
end;
$$;

revoke all on function public.enqueue_whatsapp_absence_alert() from public, anon, authenticated;
drop trigger if exists attendance_whatsapp_absence_enqueue on public.attendance_records;
create trigger attendance_whatsapp_absence_enqueue
after insert or update of status on public.attendance_records
for each row execute function public.enqueue_whatsapp_absence_alert();

comment on table public.whatsapp_school_integrations is
  'Server-only Meta WhatsApp Cloud API integration; credential payload must be AES-256-GCM encrypted by the server before storage and is never browser-readable.';
comment on table public.whatsapp_parent_consents is
  'School-scoped parent WhatsApp consent and phone verification state. Only verified opt-ins may receive business messages.';
comment on table public.whatsapp_message_outbox is
  'Server-only idempotent transactional outbox for official WhatsApp template messages.';
),
  event_type text not null check (event_type in ('absence_alert','exam_result','exam_reminder')),
  event_key text not null,
  template_name text not null,
  language_code text not null,
  template_variables jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued','sending','sent','delivered','read','failed','cancelled')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error_code text,
  last_error_message text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_outbox_parent_same_school
    foreign key (parent_profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint whatsapp_outbox_event_unique unique (school_id, event_key),
  constraint whatsapp_outbox_provider_id_unique unique (provider_message_id)
);

create index if not exists whatsapp_outbox_due_idx
  on public.whatsapp_message_outbox(next_attempt_at, created_at)
  where status = 'queued';
create index if not exists whatsapp_outbox_school_status_idx
  on public.whatsapp_message_outbox(school_id, status, created_at desc);
create index if not exists whatsapp_consent_school_status_idx
  on public.whatsapp_parent_consents(school_id, consent_status);

create table if not exists public.whatsapp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  provider_event_key text not null,
  provider_message_id text,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint whatsapp_webhook_event_unique unique (school_id, provider_event_key)
);

-- Keep credentials, queue operations, templates and webhook payloads server-only.
alter table public.whatsapp_school_integrations enable row level security;
alter table public.whatsapp_message_templates enable row level security;
alter table public.whatsapp_parent_consents enable row level security;
alter table public.whatsapp_message_outbox enable row level security;
alter table public.whatsapp_webhook_events enable row level security;

revoke all on public.whatsapp_school_integrations,
  public.whatsapp_message_templates,
  public.whatsapp_parent_consents,
  public.whatsapp_message_outbox,
  public.whatsapp_webhook_events from anon, authenticated;
grant all on public.whatsapp_school_integrations,
  public.whatsapp_message_templates,
  public.whatsapp_parent_consents,
  public.whatsapp_message_outbox,
  public.whatsapp_webhook_events to service_role;

-- Parents can read only their own consent state. Admins can inspect consent
-- within their own school. Consent writes go through authenticated server endpoints.
grant select on public.whatsapp_parent_consents to authenticated;
create policy whatsapp_parent_consent_read on public.whatsapp_parent_consents
for select to authenticated using (
  parent_profile_id = (select auth.uid())
  or (
    school_id = public.current_soul_school()
    and public.current_soul_role() in ('school_admin','principal')
  )
);

-- The first absent transition creates one idempotent message per linked,
-- opted-in, verified parent only when the school's sender and approved template
-- are ready. Correcting the record cancels queued alerts; re-marking the same
-- record absent does not generate a second alert.
create or replace function public.enqueue_whatsapp_absence_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_label text;
  school_label text;
  template_row record;
  consent_row record;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'absent' then
      return new;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status = 'absent' and old.status is distinct from 'absent' then
      -- Queue one alert for this attendance record's first absent transition.
      null;
    elsif old.status = 'absent' and new.status <> 'absent' then
      update public.whatsapp_message_outbox
         set status = 'cancelled', updated_at = now()
       where school_id = new.school_id
         and event_key like 'absence:' || new.id::text || ':%'
         and status = 'queued';
      return new;
    else
      return new;
    end if;
  end if;

    select concat_ws(' ', s.first_name, s.last_name), sc.display_name
      into student_label, school_label
    from public.students s
    join public.schools sc on sc.id = s.school_id
    where s.id = new.student_id and s.school_id = new.school_id;

    select t.template_name, t.language_code
      into template_row
    from public.whatsapp_message_templates t
    join public.whatsapp_school_integrations i
      on i.school_id = t.school_id and i.connection_status = 'connected'
    where t.school_id = new.school_id
      and t.event_type = 'absence_alert'
      and t.approval_status = 'approved'
      and t.enabled = true
    limit 1;

    if template_row.template_name is not null then
      for consent_row in
        select c.parent_profile_id, c.phone_e164
        from public.student_profile_links l
        join public.whatsapp_parent_consents c
          on c.parent_profile_id = l.profile_id
         and c.school_id = l.school_id
        where l.student_id = new.student_id
          and l.school_id = new.school_id
          and l.relationship = 'parent'
          and c.consent_status = 'opted_in'
          and c.consented_at is not null
          and c.verified_at is not null
      loop
        insert into public.whatsapp_message_outbox (
          school_id, parent_profile_id, recipient_phone_e164,
          event_type, event_key, template_name, language_code,
          template_variables
        ) values (
          new.school_id, consent_row.parent_profile_id, consent_row.phone_e164,
          'absence_alert',
          'absence:' || new.id::text || ':' || consent_row.parent_profile_id::text,
          template_row.template_name, template_row.language_code,
          jsonb_build_object(
            'student_name', coalesce(student_label, 'Student'),
            'attendance_date', to_char(
              (select attendance_date from public.attendance_sessions
               where id = new.session_id and school_id = new.school_id), 'YYYY-MM-DD'
            ),
            'school_name', coalesce(school_label, 'School')
          )
        )
        on conflict (school_id, event_key) do nothing;
      end loop;
    end if;

  end if;

  return new;
end;
$$;

revoke all on function public.enqueue_whatsapp_absence_alert() from public, anon, authenticated;
drop trigger if exists attendance_whatsapp_absence_enqueue on public.attendance_records;
create trigger attendance_whatsapp_absence_enqueue
after insert or update of status on public.attendance_records
for each row execute function public.enqueue_whatsapp_absence_alert();

comment on table public.whatsapp_school_integrations is
  'Server-only Meta WhatsApp Cloud API integration; credential payload must be AES-256-GCM encrypted by the server before storage and is never browser-readable.';
comment on table public.whatsapp_parent_consents is
  'School-scoped parent WhatsApp consent and phone verification state. Only verified opt-ins may receive business messages.';
comment on table public.whatsapp_message_outbox is
  'Server-only idempotent transactional outbox for official WhatsApp template messages.';
