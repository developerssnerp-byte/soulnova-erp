-- Restrict teacher attendance access and writes to classes assigned to the teacher.
drop policy if exists attendance_sessions_read on public.attendance_sessions;
create policy attendance_sessions_read on public.attendance_sessions
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal','accountant','hr_manager')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.class_subjects cs
      where cs.school_id = attendance_sessions.school_id
        and cs.class_id = attendance_sessions.class_id
        and cs.teacher_id = auth.uid()
    ))
  )
);

drop policy if exists attendance_sessions_manage on public.attendance_sessions;
create policy attendance_sessions_manage on public.attendance_sessions
for all to authenticated
using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.class_subjects cs
      where cs.school_id = attendance_sessions.school_id
        and cs.class_id = attendance_sessions.class_id
        and cs.teacher_id = auth.uid()
    ))
  )
)
with check (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.class_subjects cs
      where cs.school_id = attendance_sessions.school_id
        and cs.class_id = attendance_sessions.class_id
        and cs.teacher_id = auth.uid()
    ))
  )
);

drop policy if exists attendance_records_read on public.attendance_records;
create policy attendance_records_read on public.attendance_records
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal','accountant','hr_manager')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.attendance_sessions s
      join public.class_subjects cs
        on cs.school_id = s.school_id and cs.class_id = s.class_id
      where s.id = attendance_records.session_id
        and s.school_id = attendance_records.school_id
        and cs.teacher_id = auth.uid()
    ))
  )
);

drop policy if exists attendance_records_manage on public.attendance_records;
create policy attendance_records_manage on public.attendance_records
for all to authenticated
using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.attendance_sessions s
      join public.class_subjects cs
        on cs.school_id = s.school_id and cs.class_id = s.class_id
      where s.id = attendance_records.session_id
        and s.school_id = attendance_records.school_id
        and cs.teacher_id = auth.uid()
    ))
  )
)
with check (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.attendance_sessions s
      join public.class_subjects cs
        on cs.school_id = s.school_id and cs.class_id = s.class_id
      where s.id = attendance_records.session_id
        and s.school_id = attendance_records.school_id
        and cs.teacher_id = auth.uid()
    ))
  )
);
