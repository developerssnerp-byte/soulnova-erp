-- Reconstructed from the live production pg_policies catalog.
-- This migration is already recorded as applied in production (20261229060137).
-- Do not re-apply it to the production database.
create policy whatsapp_delivery_logs_read
on public.whatsapp_delivery_logs
for select to authenticated
using (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (
    recipient_profile_id = (select auth.uid())
    and school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) = 'parent'
  )
  or (select private.current_soul_role()) = 'super_admin'
);

create policy whatsapp_templates_school_manage
on public.whatsapp_message_templates
for all to authenticated
using (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
)
with check (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
);

create policy whatsapp_templates_staff_read
on public.whatsapp_message_templates
for select to authenticated
using (
  school_id = (select private.current_soul_school())
  and (select private.current_soul_role()) in (
    'school_admin','principal','accountant','hr_manager',
    'teacher','librarian','transport_manager'
  )
);

create policy whatsapp_consents_parent_insert
on public.whatsapp_parent_consents
for insert to authenticated
with check (
  profile_id = (select auth.uid())
  and school_id = (select private.current_soul_school())
  and (select private.current_soul_role()) = 'parent'
);

create policy whatsapp_consents_parent_update
on public.whatsapp_parent_consents
for update to authenticated
using (
  profile_id = (select auth.uid())
  and school_id = (select private.current_soul_school())
  and (select private.current_soul_role()) = 'parent'
)
with check (
  profile_id = (select auth.uid())
  and school_id = (select private.current_soul_school())
  and (select private.current_soul_role()) = 'parent'
);

create policy whatsapp_consents_read
on public.whatsapp_parent_consents
for select to authenticated
using (
  (
    profile_id = (select auth.uid())
    and school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) = 'parent'
  )
  or (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
);

create policy whatsapp_consents_school_manage
on public.whatsapp_parent_consents
for all to authenticated
using (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
)
with check (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
);

create policy whatsapp_settings_school_manage
on public.whatsapp_school_settings
for all to authenticated
using (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
)
with check (
  (
    school_id = (select private.current_soul_school())
    and (select private.current_soul_role()) in ('school_admin','principal')
  )
  or (select private.current_soul_role()) = 'super_admin'
);
