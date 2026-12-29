-- Correct E.164 regex constraints to match a literal plus sign.
alter table public.whatsapp_parent_consents drop constraint if exists whatsapp_parent_consents_phone_e164_check;
alter table public.whatsapp_parent_consents add constraint whatsapp_parent_consents_phone_e164_check
  check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$');
alter table public.whatsapp_delivery_logs drop constraint if exists whatsapp_delivery_logs_phone_e164_check;
alter table public.whatsapp_delivery_logs add constraint whatsapp_delivery_logs_phone_e164_check
  check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$');
alter table public.whatsapp_phone_verification_codes drop constraint if exists whatsapp_phone_verification_codes_phone_e164_check;
alter table public.whatsapp_phone_verification_codes add constraint whatsapp_phone_verification_codes_phone_e164_check
  check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$');
