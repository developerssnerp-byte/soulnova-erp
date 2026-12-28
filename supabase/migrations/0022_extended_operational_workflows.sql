-- SoulNova extended operational workflows: transport assignments, leave, homework,
-- parent-teacher conversations, detailed report cards and platform subscription ledger.
-- All tenant tables are school-scoped and protected by RLS.

alter table public.transport_vehicles
  add constraint transport_vehicles_id_school_unique unique (id, school_id);

create table public.transport_student_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  academic_year_id uuid not null,
  route_id uuid not null,
  vehicle_id uuid,
  pickup_point text not null,
  dropoff_point text,
  starts_on date not null default current_date,
  ends_on date,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transport_assignment_student_school foreign key (student_id,school_id)
    references public.students(id,school_id) on delete cascade,
  constraint transport_assignment_year_school foreign key (academic_year_id,school_id)
    references public.academic_years(id,school_id) on delete restrict,
  constraint transport_assignment_route_school foreign key (route_id,school_id)
    references public.transport_routes(id,school_id) on delete restrict,
  constraint transport_assignment_vehicle_school foreign key (vehicle_id,school_id)
    references public.transport_vehicles(id,school_id) on delete restrict,
  constraint transport_assignment_dates check (ends_on is null or ends_on >= starts_on)
);
create unique index transport_one_active_assignment_per_student
  on public.transport_student_assignments(student_id) where is_active;
create index transport_assignments_school_route_idx
  on public.transport_student_assignments(school_id,route_id,is_active);
alter table public.transport_student_assignments enable row level security;
create policy transport_assignments_read on public.transport_student_assignments
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal','transport_manager','accountant')
    or exists (select 1 from public.student_profile_links l
      where l.school_id=transport_student_assignments.school_id
        and l.student_id=transport_student_assignments.student_id
        and l.profile_id=(select auth.uid())
        and l.relationship=public.current_soul_role())
  )
);
create policy transport_assignments_manage on public.transport_student_assignments
for all to authenticated
using (school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager'))
with check (school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager'));
grant select,insert,update,delete on public.transport_student_assignments to authenticated;

create table public.staff_leave_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  profile_id uuid not null,
  leave_type text not null,
  starts_on date not null,
  ends_on date not null,
  reason text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_staff_same_school foreign key (profile_id,school_id)
    references public.profiles(id,school_id) on delete cascade,
  constraint leave_dates_valid check (ends_on >= starts_on),
  constraint leave_review_consistent check (
    (status in ('approved','rejected') and reviewed_by is not null and reviewed_at is not null)
    or status in ('pending','cancelled')
  )
);
create index staff_leave_school_dates_idx
  on public.staff_leave_requests(school_id,starts_on desc,status);
alter table public.staff_leave_requests enable row level security;
create policy staff_leave_read on public.staff_leave_requests
for select to authenticated using (
  school_id=public.current_soul_school()
  and (profile_id=(select auth.uid())
    or public.current_soul_role() in ('school_admin','principal','hr_manager'))
);
create policy staff_leave_create_self on public.staff_leave_requests
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and profile_id=(select auth.uid())
  and public.current_soul_role() in ('school_admin','principal','accountant','hr_manager','teacher','librarian','transport_manager')
);
create policy staff_leave_review on public.staff_leave_requests
for update to authenticated
using (school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'))
with check (school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager')
  and (status not in ('approved','rejected') or reviewed_by=(select auth.uid())));
grant select,insert,update on public.staff_leave_requests to authenticated;

create table public.homework_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  class_subject_id uuid not null,
  section_id uuid,
  title text not null,
  instructions text not null default '',
  assigned_on date not null default current_date,
  due_on date not null,
  status text not null default 'published' check (status in ('draft','published','closed')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint homework_year_school foreign key (academic_year_id,school_id)
    references public.academic_years(id,school_id) on delete restrict,
  constraint homework_class_subject_school foreign key (class_subject_id,school_id)
    references public.class_subjects(id,school_id) on delete cascade,
  constraint homework_section_class_school foreign key (section_id,school_id)
    references public.sections(id,school_id) on delete restrict,
  constraint homework_dates_valid check (due_on >= assigned_on),
  constraint homework_id_school_unique unique(id,school_id)
);
create or replace function public.validate_homework_section_scope()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare assigned_class uuid;
begin
  select cs.class_id into assigned_class
  from public.class_subjects cs
  where cs.id=new.class_subject_id and cs.school_id=new.school_id;
  if assigned_class is null then
    raise exception 'Homework subject assignment was not found in this school.';
  end if;
  if new.section_id is not null and not exists (
    select 1 from public.sections s
    where s.id=new.section_id and s.school_id=new.school_id and s.class_id=assigned_class
  ) then
    raise exception 'Selected section does not belong to the assigned class.';
  end if;
  return new;
end;
$fn$;
create trigger homework_section_scope_guard
before insert or update of school_id,class_subject_id,section_id
on public.homework_assignments
for each row execute function public.validate_homework_section_scope();

create index homework_school_due_idx on public.homework_assignments(school_id,due_on,status);
alter table public.homework_assignments enable row level security;
create policy homework_read on public.homework_assignments
for select to authenticated using (
  school_id=public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.class_subjects cs
      where cs.id=homework_assignments.class_subject_id
        and cs.school_id=homework_assignments.school_id
        and cs.teacher_id=(select auth.uid()))
    or (status='published' and exists (
      select 1 from public.student_enrollments e
      join public.student_profile_links l
        on l.student_id=e.student_id and l.school_id=e.school_id
      join public.class_subjects cs
        on cs.id=homework_assignments.class_subject_id and cs.school_id=e.school_id
      where e.school_id=homework_assignments.school_id
        and e.academic_year_id=homework_assignments.academic_year_id
        and e.class_id=cs.class_id
        and (homework_assignments.section_id is null or e.section_id=homework_assignments.section_id)
        and e.status='enrolled'
        and l.profile_id=(select auth.uid())
        and l.relationship=public.current_soul_role()
    ))
  )
);
create policy homework_insert on public.homework_assignments
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and created_by=(select auth.uid())
  and (public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.class_subjects cs
      where cs.id=homework_assignments.class_subject_id
        and cs.school_id=homework_assignments.school_id
        and cs.teacher_id=(select auth.uid())))
);
create policy homework_update on public.homework_assignments
for update to authenticated
using (school_id=public.current_soul_school()
  and (public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.class_subjects cs
      where cs.id=homework_assignments.class_subject_id
        and cs.school_id=homework_assignments.school_id
        and cs.teacher_id=(select auth.uid()))))
with check (school_id=public.current_soul_school()
  and (public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.class_subjects cs
      where cs.id=homework_assignments.class_subject_id
        and cs.school_id=homework_assignments.school_id
        and cs.teacher_id=(select auth.uid()))));
create policy homework_delete on public.homework_assignments
for delete to authenticated using (
  school_id=public.current_soul_school()
  and (public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.class_subjects cs
      where cs.id=homework_assignments.class_subject_id
        and cs.school_id=homework_assignments.school_id
        and cs.teacher_id=(select auth.uid())))
);
grant select,insert,update,delete on public.homework_assignments to authenticated;

create table public.homework_submissions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  homework_id uuid not null,
  student_id uuid not null,
  submission_text text,
  attachment_url text,
  submitted_at timestamptz,
  status text not null default 'not_submitted'
    check (status in ('not_submitted','submitted','late','graded','returned')),
  marks_obtained numeric(7,2),
  feedback text,
  graded_by uuid references public.profiles(id) on delete set null,
  graded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint homework_submission_assignment_school foreign key (homework_id,school_id)
    references public.homework_assignments(id,school_id) on delete cascade,
  constraint homework_submission_student_school foreign key (student_id,school_id)
    references public.students(id,school_id) on delete cascade,
  constraint homework_submission_unique unique (homework_id,student_id),
  constraint homework_marks_nonnegative check (marks_obtained is null or marks_obtained >= 0)
);
alter table public.homework_submissions enable row level security;
create policy homework_submissions_read on public.homework_submissions
for select to authenticated using (
  school_id=public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.student_profile_links l
      where l.school_id=homework_submissions.school_id
        and l.student_id=homework_submissions.student_id
        and l.profile_id=(select auth.uid())
        and l.relationship=public.current_soul_role())
    or exists (select 1 from public.homework_assignments h
      join public.class_subjects cs on cs.id=h.class_subject_id and cs.school_id=h.school_id
      where h.id=homework_submissions.homework_id
        and h.school_id=homework_submissions.school_id
        and cs.teacher_id=(select auth.uid()))
  )
);
create policy homework_submissions_student_insert on public.homework_submissions
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and public.current_soul_role()='student'
  and exists (select 1 from public.student_profile_links l
    where l.school_id=homework_submissions.school_id
      and l.student_id=homework_submissions.student_id
      and l.profile_id=(select auth.uid()) and l.relationship='student')
);
create policy homework_submissions_teacher_grade on public.homework_submissions
for update to authenticated
using (school_id=public.current_soul_school()
  and exists (select 1 from public.homework_assignments h
    join public.class_subjects cs on cs.id=h.class_subject_id and cs.school_id=h.school_id
    where h.id=homework_submissions.homework_id
      and h.school_id=homework_submissions.school_id
      and cs.teacher_id=(select auth.uid())))
with check (school_id=public.current_soul_school()
  and graded_by=(select auth.uid())
  and exists (select 1 from public.homework_assignments h
    join public.class_subjects cs on cs.id=h.class_subject_id and cs.school_id=h.school_id
    where h.id=homework_submissions.homework_id
      and h.school_id=homework_submissions.school_id
      and cs.teacher_id=(select auth.uid())));
grant select,insert,update on public.homework_submissions to authenticated;

create table public.parent_teacher_conversations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  parent_profile_id uuid not null,
  teacher_profile_id uuid not null,
  class_subject_id uuid not null,
  subject text not null,
  status text not null default 'open' check (status in ('open','closed')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversation_student_school foreign key (student_id,school_id)
    references public.students(id,school_id) on delete cascade,
  constraint conversation_parent_school foreign key (parent_profile_id,school_id)
    references public.profiles(id,school_id) on delete cascade,
  constraint conversation_teacher_school foreign key (teacher_profile_id,school_id)
    references public.profiles(id,school_id) on delete cascade,
  constraint conversation_class_subject_school foreign key (class_subject_id,school_id)
    references public.class_subjects(id,school_id) on delete cascade,
  constraint conversation_unique unique(student_id,parent_profile_id,teacher_profile_id,class_subject_id),
  constraint conversation_id_school_unique unique(id,school_id)
);
create index parent_teacher_conversations_school_updated_idx
  on public.parent_teacher_conversations(school_id,updated_at desc);
alter table public.parent_teacher_conversations enable row level security;
create policy parent_teacher_conversations_read on public.parent_teacher_conversations
for select to authenticated using (
  school_id=public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or parent_profile_id=(select auth.uid())
    or teacher_profile_id=(select auth.uid())
  )
);
create policy parent_teacher_conversations_create on public.parent_teacher_conversations
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and created_by=(select auth.uid())
  and exists (select 1 from public.student_enrollments e
    join public.student_profile_links l
      on l.student_id=e.student_id and l.school_id=e.school_id
    join public.class_subjects cs
      on cs.id=parent_teacher_conversations.class_subject_id
      and cs.school_id=e.school_id and cs.class_id=e.class_id
    where e.school_id=parent_teacher_conversations.school_id
      and e.student_id=parent_teacher_conversations.student_id
      and e.status='enrolled'
      and l.profile_id=parent_teacher_conversations.parent_profile_id
      and l.relationship='parent'
      and cs.teacher_id=parent_teacher_conversations.teacher_profile_id
      and ((public.current_soul_role()='parent' and parent_profile_id=(select auth.uid()))
        or (public.current_soul_role()='teacher' and teacher_profile_id=(select auth.uid()))))
);
grant select,insert on public.parent_teacher_conversations to authenticated;

create table public.parent_teacher_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  conversation_id uuid not null,
  sender_profile_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint parent_teacher_message_conversation_school foreign key (conversation_id,school_id)
    references public.parent_teacher_conversations(id,school_id) on delete cascade,
  constraint parent_teacher_message_sender_school foreign key (sender_profile_id,school_id)
    references public.profiles(id,school_id) on delete restrict,
  constraint parent_teacher_message_body_length check (length(trim(body)) between 1 and 10000)
);
create index parent_teacher_messages_conversation_idx
  on public.parent_teacher_messages(conversation_id,created_at);
alter table public.parent_teacher_messages enable row level security;
create policy parent_teacher_messages_read on public.parent_teacher_messages
for select to authenticated using (
  school_id=public.current_soul_school()
  and exists (select 1 from public.parent_teacher_conversations c
    where c.id=parent_teacher_messages.conversation_id
      and c.school_id=parent_teacher_messages.school_id
      and ((c.parent_profile_id=(select auth.uid()))
        or (c.teacher_profile_id=(select auth.uid()))
        or public.current_soul_role() in ('school_admin','principal')))
);
create policy parent_teacher_messages_send on public.parent_teacher_messages
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and sender_profile_id=(select auth.uid())
  and exists (select 1 from public.parent_teacher_conversations c
    where c.id=parent_teacher_messages.conversation_id
      and c.school_id=parent_teacher_messages.school_id
      and (c.parent_profile_id=(select auth.uid()) or c.teacher_profile_id=(select auth.uid())))
);
create policy parent_teacher_messages_mark_read on public.parent_teacher_messages
for update to authenticated
using (school_id=public.current_soul_school()
  and exists (select 1 from public.parent_teacher_conversations c
    where c.id=parent_teacher_messages.conversation_id
      and c.school_id=parent_teacher_messages.school_id
      and (c.parent_profile_id=(select auth.uid()) or c.teacher_profile_id=(select auth.uid()))))
with check (school_id=public.current_soul_school()
  and exists (select 1 from public.parent_teacher_conversations c
    where c.id=parent_teacher_messages.conversation_id
      and c.school_id=parent_teacher_messages.school_id
      and (c.parent_profile_id=(select auth.uid()) or c.teacher_profile_id=(select auth.uid()))));
grant select,insert on public.parent_teacher_messages to authenticated;

create table public.platform_subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  invoice_number text not null unique,
  plan_name text not null,
  period_start date not null,
  period_end date not null,
  due_on date not null,
  subtotal numeric(12,2) not null check (subtotal>=0),
  tax_amount numeric(12,2) not null default 0 check (tax_amount>=0),
  total_amount numeric(12,2) generated always as (subtotal+tax_amount) stored,
  currency text not null default 'INR',
  status text not null default 'draft'
    check (status in ('draft','issued','partially_paid','paid','overdue','void')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_invoice_period_valid check (period_end>=period_start),
  constraint subscription_invoice_id_school_unique unique(id,school_id)
);
create index platform_subscription_invoices_school_idx
  on public.platform_subscription_invoices(school_id,due_on desc);
alter table public.platform_subscription_invoices enable row level security;
create policy platform_subscription_invoices_super_admin on public.platform_subscription_invoices
for all to authenticated
using (public.current_soul_role()='super_admin')
with check (public.current_soul_role()='super_admin');
grant select,insert,update,delete on public.platform_subscription_invoices to authenticated;

create table public.platform_subscription_transactions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  invoice_id uuid not null,
  amount numeric(12,2) not null check (amount>0),
  currency text not null default 'INR',
  provider text not null default 'manual',
  provider_reference text,
  status text not null default 'succeeded'
    check (status in ('pending','succeeded','failed','refunded')),
  received_at timestamptz not null default now(),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint subscription_transaction_invoice_school foreign key (invoice_id,school_id)
    references public.platform_subscription_invoices(id,school_id) on delete restrict
);
create unique index platform_subscription_provider_reference_unique
  on public.platform_subscription_transactions(provider,provider_reference)
  where provider_reference is not null;
alter table public.platform_subscription_transactions enable row level security;
create policy platform_subscription_transactions_super_admin on public.platform_subscription_transactions
for all to authenticated
using (public.current_soul_role()='super_admin')
with check (public.current_soul_role()='super_admin');
grant select,insert,update,delete on public.platform_subscription_transactions to authenticated;

create or replace view public.published_student_report_cards
with (security_barrier=true)
as
select
  em.school_id,
  em.student_id,
  s.admission_number,
  s.first_name,
  s.last_name,
  ex.id as exam_id,
  ex.name as exam_name,
  ex.academic_year_id,
  count(*)::integer as subject_count,
  sum(coalesce(em.marks_obtained,0))::numeric(10,2) as marks_obtained,
  sum(es.max_marks)::numeric(10,2) as maximum_marks,
  round((sum(coalesce(em.marks_obtained,0))/nullif(sum(es.max_marks),0))*100,2) as percentage,
  count(*) filter (where coalesce(em.marks_obtained,0)>=es.passing_marks)::integer as subjects_passed,
  case when bool_and(coalesce(em.marks_obtained,0)>=es.passing_marks) then 'Pass' else 'Needs improvement' end as result
from public.exam_marks em
join public.students s on s.id=em.student_id and s.school_id=em.school_id
join public.exam_subjects es on es.id=em.exam_subject_id and es.school_id=em.school_id
join public.exams ex on ex.id=es.exam_id and ex.school_id=es.school_id
where ex.status='published'
  and em.school_id=public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or exists (select 1 from public.student_profile_links l
      where l.school_id=em.school_id and l.student_id=em.student_id
        and l.profile_id=(select auth.uid())
        and l.relationship=public.current_soul_role())
  )
group by em.school_id,em.student_id,s.admission_number,s.first_name,s.last_name,
  ex.id,ex.name,ex.academic_year_id;

revoke all on public.published_student_report_cards from public,anon;
grant select on public.published_student_report_cards to authenticated;
