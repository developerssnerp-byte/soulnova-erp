-- Atomic, school-scoped student + enrollment import for Google Sheets batches.
-- Enforce admission-number uniqueness even when case or surrounding whitespace differs.
-- Existing conflicting data must be resolved before this migration can be applied.
create unique index if not exists students_admission_number_normalized_unique
  on public.students (school_id, lower(btrim(admission_number)));

-- Runs as the caller (SECURITY INVOKER) so existing RLS policies remain in force.
create or replace function public.import_students_with_enrollments(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_id uuid,
  p_section_id uuid,
  p_students jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_school_id is null
     or p_school_id is distinct from public.current_soul_school()
     or coalesce(public.current_soul_role(), '') not in ('school_admin', 'principal') then
    raise exception 'You are not authorised to import students for this school'
      using errcode = '42501';
  end if;

  if p_students is null or jsonb_typeof(p_students) <> 'array' then
    raise exception 'Student payload must be a JSON array' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_students);
  if v_count < 1 or v_count > 500 then
    raise exception 'Import batch must contain between 1 and 500 students'
      using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.academic_years y
    where y.id = p_academic_year_id and y.school_id = p_school_id
  ) then
    raise exception 'Selected academic year does not belong to this school'
      using errcode = '23503';
  end if;

  if not exists (
    select 1 from public.classes c
    where c.id = p_class_id and c.school_id = p_school_id
  ) then
    raise exception 'Selected class does not belong to this school'
      using errcode = '23503';
  end if;

  if p_section_id is not null and not exists (
    select 1 from public.sections s
    where s.id = p_section_id
      and s.school_id = p_school_id
      and s.class_id = p_class_id
  ) then
    raise exception 'Selected section does not belong to this class and school'
      using errcode = '23503';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_students) as x(admission_number text, first_name text)
    where nullif(btrim(x.admission_number), '') is null
       or nullif(btrim(x.first_name), '') is null
  ) then
    raise exception 'Every row requires an admission number and first name'
      using errcode = '22023';
  end if;

  if exists (
    select lower(btrim(x.admission_number))
    from jsonb_to_recordset(p_students) as x(admission_number text)
    group by lower(btrim(x.admission_number))
    having count(*) > 1
  ) then
    raise exception 'Duplicate admission numbers exist in this batch'
      using errcode = '23505';
  end if;

  with input_rows as (
    select
      btrim(x.admission_number) as admission_number,
      btrim(x.first_name) as first_name,
      nullif(btrim(x.last_name), '') as last_name,
      x.date_of_birth,
      nullif(btrim(x.gender), '') as gender,
      nullif(btrim(x.email), '') as email,
      nullif(btrim(x.phone), '') as phone,
      nullif(btrim(x.address), '') as address,
      nullif(btrim(x.guardian_name), '') as guardian_name,
      nullif(btrim(x.guardian_phone), '') as guardian_phone,
      coalesce(x.admission_date, current_date) as admission_date,
      nullif(btrim(x.roll_number), '') as roll_number
    from jsonb_to_recordset(p_students) as x(
      admission_number text,
      first_name text,
      last_name text,
      date_of_birth date,
      gender text,
      email text,
      phone text,
      address text,
      guardian_name text,
      guardian_phone text,
      admission_date date,
      roll_number text
    )
  ),
  inserted_students as (
    insert into public.students (
      school_id, admission_number, first_name, last_name, date_of_birth,
      gender, email, phone, address, guardian_name, guardian_phone, admission_date
    )
    select
      p_school_id, i.admission_number, i.first_name, i.last_name, i.date_of_birth,
      i.gender, i.email, i.phone, i.address, i.guardian_name, i.guardian_phone, i.admission_date
    from input_rows i
    returning id, admission_number
  )
  insert into public.student_enrollments (
    school_id, student_id, academic_year_id, class_id, section_id, roll_number
  )
  select
    p_school_id, s.id, p_academic_year_id, p_class_id, p_section_id, i.roll_number
  from inserted_students s
  join input_rows i on i.admission_number = s.admission_number;

  return v_count;
end;
$$;

revoke all on function public.import_students_with_enrollments(uuid, uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.import_students_with_enrollments(uuid, uuid, uuid, uuid, jsonb) to authenticated;

comment on function public.import_students_with_enrollments(uuid, uuid, uuid, uuid, jsonb)
is 'Atomically creates a school-scoped student batch and matching academic-year enrollments; caller RLS remains active.';
