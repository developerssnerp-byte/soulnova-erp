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
  join public.schools sch on sch.id=es.school_id
  join public.class_subjects cs on cs.id=es.class_subject_id and cs.school_id=es.school_id
  join public.student_enrollments e on e.school_id=cs.school_id and e.class_id=cs.class_id
    and e.academic_year_id=ex.academic_year_id and e.status='enrolled'
  join public.students s on s.id=e.student_id and s.school_id=e.school_id
  join public.student_profile_links l on l.student_id=e.student_id and l.school_id=e.school_id and l.relationship='parent'
  join public.whatsapp_parent_consents c on c.profile_id=l.profile_id and c.school_id=l.school_id
  join public.whatsapp_message_templates t on t.school_id=es.school_id and t.event_key='exam_reminder' and t.active and t.approved
  join public.whatsapp_school_settings w on w.school_id=es.school_id and w.enabled
  join public.subjects sub on sub.id=cs.subject_id and sub.school_id=cs.school_id
  where es.exam_date=(timezone(sch.timezone,now())::date)+p_days and ex.status='scheduled'
    and c.consent_status='opted_in' and c.phone_verified_at is not null
  on conflict(school_id,recipient_profile_id,event_key,event_ref) do nothing;
  get diagnostics queued_count=row_count;
  return queued_count;
end; $fn$;
revoke all on function public.enqueue_whatsapp_exam_reminders(integer) from public,anon,authenticated;
grant execute on function public.enqueue_whatsapp_exam_reminders(integer) to service_role;
