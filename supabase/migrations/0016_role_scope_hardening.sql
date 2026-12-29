-- Tighten student data visibility for staff roles and class-assigned teachers.
drop policy if exists students_school_read on public.students;
create policy students_school_read on public.students
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant')
);

drop policy if exists exam_subjects_read on public.exam_subjects;
create policy exam_subjects_read on public.exam_subjects
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.class_subjects cs
      where cs.id = exam_subjects.class_subject_id
        and cs.school_id = exam_subjects.school_id
        and cs.teacher_id = auth.uid()
    ))
  )
);

drop policy if exists exam_marks_read on public.exam_marks;
create policy exam_marks_read on public.exam_marks
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.exam_subjects es
      join public.class_subjects cs
        on cs.id = es.class_subject_id and cs.school_id = es.school_id
      where es.id = exam_marks.exam_subject_id
        and es.school_id = exam_marks.school_id
        and cs.teacher_id = auth.uid()
    ))
    or (public.current_soul_role() in ('student','parent') and exists (
      select 1 from public.student_profile_links l
      join public.exam_subjects es on es.id = exam_marks.exam_subject_id
        and es.school_id = exam_marks.school_id
      join public.exams ex on ex.id = es.exam_id and ex.school_id = es.school_id
      where l.student_id = exam_marks.student_id and l.school_id = exam_marks.school_id
        and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
        and ex.status = 'published'
    ))
  )
);

drop policy if exists attendance_sessions_read on public.attendance_sessions;
create policy attendance_sessions_read on public.attendance_sessions
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.class_subjects cs
      where cs.school_id = attendance_sessions.school_id
        and cs.class_id = attendance_sessions.class_id
        and cs.teacher_id = auth.uid()
    ))
    or (public.current_soul_role() in ('student','parent') and exists (
      select 1 from public.attendance_records ar
      join public.student_profile_links l
        on l.student_id = ar.student_id and l.school_id = ar.school_id
      where ar.session_id = attendance_sessions.id
        and l.profile_id = auth.uid()
        and l.relationship = public.current_soul_role()
    ))
  )
);

drop policy if exists attendance_records_read on public.attendance_records;
create policy attendance_records_read on public.attendance_records
for select to authenticated using (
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
    or (public.current_soul_role() in ('student','parent') and exists (
      select 1 from public.student_profile_links l
      where l.student_id = attendance_records.student_id
        and l.school_id = attendance_records.school_id
        and l.profile_id = auth.uid()
        and l.relationship = public.current_soul_role()
    ))
  )
);
