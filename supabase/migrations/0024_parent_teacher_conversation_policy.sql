-- Correct parent conversation creation to use the narrowly scoped directory view.
-- Parents cannot directly read class_subjects; the directory view reveals only teachers
-- assigned to the authenticated parent's currently enrolled linked children.
drop policy if exists parent_teacher_conversations_create on public.parent_teacher_conversations;
create policy parent_teacher_conversations_create on public.parent_teacher_conversations
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and created_by=(select auth.uid())
  and (
    (
      public.current_soul_role()='parent'
      and parent_profile_id=(select auth.uid())
      and exists (
        select 1 from public.parent_teacher_directory d
        where d.school_id=parent_teacher_conversations.school_id
          and d.student_id=parent_teacher_conversations.student_id
          and d.teacher_profile_id=parent_teacher_conversations.teacher_profile_id
          and d.class_subject_id=parent_teacher_conversations.class_subject_id
      )
    )
    or
    (
      public.current_soul_role()='teacher'
      and teacher_profile_id=(select auth.uid())
      and exists (
        select 1 from public.student_enrollments e
        join public.class_subjects cs
          on cs.id=parent_teacher_conversations.class_subject_id
          and cs.school_id=e.school_id
          and cs.class_id=e.class_id
        join public.student_profile_links l
          on l.student_id=e.student_id and l.school_id=e.school_id
        where e.school_id=parent_teacher_conversations.school_id
          and e.student_id=parent_teacher_conversations.student_id
          and e.status='enrolled'
          and l.profile_id=parent_teacher_conversations.parent_profile_id
          and l.relationship='parent'
          and cs.teacher_id=(select auth.uid())
      )
    )
  )
);
