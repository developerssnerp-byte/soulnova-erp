-- Explicitly deny every client-side operation on OTP verification codes.
-- Only trusted server-side Edge Functions using service_role may access these rows.
-- This migration is already recorded as applied in production (20261229060154).
-- Do not re-apply it to the production database.
create policy whatsapp_phone_codes_no_client_access
on public.whatsapp_phone_verification_codes
for all to authenticated
using (false)
with check (false);
