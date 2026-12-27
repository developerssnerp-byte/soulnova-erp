-- Teacher assignments must reference an active teacher in the same school.
create or replace function public.validate_class_subject_teacher_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  assigned_role text;
  assigned_school uuid;
  assigned_status text;
begin
  if new.teacher_id is null then return new; end if;
  select role, school_id, account_status
    into assigned_role, assigned_school, assigned_status
  from public.profiles
  where id = new.teacher_id;
  if assigned_role is distinct from 'teacher'
    or assigned_school is distinct from new.school_id
    or assigned_status is distinct from 'active' then
    raise exception 'Class subject teacher must be an active teacher in this school';
  end if;
  return new;
end;
$$;

create trigger class_subject_teacher_scope_guard
before insert or update of teacher_id, school_id on public.class_subjects
for each row execute function public.validate_class_subject_teacher_scope();

create or replace function public.validate_section_class_teacher_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  assigned_role text;
  assigned_school uuid;
  assigned_status text;
begin
  if new.class_teacher_id is null then return new; end if;
  select role, school_id, account_status
    into assigned_role, assigned_school, assigned_status
  from public.profiles
  where id = new.class_teacher_id;
  if assigned_role is distinct from 'teacher'
    or assigned_school is distinct from new.school_id
    or assigned_status is distinct from 'active' then
    raise exception 'Class teacher must be an active teacher in this school';
  end if;
  return new;
end;
$$;

create trigger section_class_teacher_scope_guard
before insert or update of class_teacher_id, school_id on public.sections
for each row execute function public.validate_section_class_teacher_scope();
