# SoulNova WhatsApp Business Platform setup

## Product behaviour

Each school connects its own official WhatsApp Business Platform (Cloud API) sender. The sender is the school's business phone number; it is not a parent's number. Parents receive messages at their verified, consented WhatsApp numbers stored against their linked parent profile.

Super Admin can view integration health across schools. A School Admin (and an authorised Principal, if granted) can configure only their own school's connection, templates, consent settings and delivery history.

## Per-school connection fields

Store non-secret identifiers in a school-scoped integration record:
- `school_id`
- `provider` = `meta_whatsapp_cloud_api`
- `display_phone_number` (E.164 / Meta-provided display format)
- `phone_number_id` (Meta Phone Number ID; sender API identifier)
- `waba_id` (WhatsApp Business Account ID)
- `business_name`
- `connection_status`, `verified_at`, `last_tested_at`
- `created_by`, `updated_by`, timestamps

Keep the Meta access token, app secret and webhook verify token exclusively in Supabase Edge Function secrets or an approved server-side secret store. Never put them in Vite environment variables, browser storage, client responses, logs, source control or this settings table. If schools require separate credentials, use a server-side secret reference keyed to the school, not a plaintext token column.

## Admin setup flow

1. Open School Admin → Settings → WhatsApp Business.
2. Connect the school's official Meta Business / WhatsApp Business Account.
3. Enter or select the Meta Phone Number ID and WABA ID; display the sender number for confirmation.
4. Configure the server-side credential securely through the deployment's protected secret-management process.
5. Configure the webhook callback and verify token; verify Meta webhook signatures server-side.
6. Map approved Meta message templates to SoulNova events and languages.
7. Verify parent phone numbers in E.164 format and record explicit WhatsApp consent. Support opt-out and suppress future sends immediately.
8. Send a controlled test message to an opted-in test contact and show connection/test status.

## Automated events

- Absence: enqueue only when an attendance record transitions to `absent`; idempotency key must prevent duplicate sends for the same student, session and event.
- Exam result: enqueue only after an authorised publish action. Prefer a secure authenticated result link; never send draft marks.
- Exam reminder: schedule from published timetable data using the school's timezone and configured lead time.

Use approved WhatsApp templates for business-initiated messages when required by Meta policy. Do not use unofficial WhatsApp Web automation.

## Delivery and operational safeguards

- Queue outbound messages server-side; use bounded retries with exponential backoff and provider rate-limit handling.
- Persist status transitions (queued, sent, delivered, read, failed), provider message ID, timestamps and a sanitised failure reason.
- Verify webhook signatures and reject invalid callbacks.
- Enforce school_id on every read/write and resolve recipients only through verified parent-student links.
- Audit configuration changes and manual sends.
- Minimise personal data in logs; never log access tokens or full message payloads containing student data.
- Add tests for tenant isolation, opt-out, duplicate events, webhook verification, retries and suppression of unpublished results.

## Required Meta onboarding inputs

For each school, the authorised school owner must provide/configure:
- A Meta Business Portfolio with WhatsApp Business Account access.
- An eligible WhatsApp Business sender number and its Phone Number ID.
- WABA ID.
- A securely provisioned access token with required permissions.
- Webhook callback URL and verification handshake.
- Approved message templates (including language variants) for absence, exam reminder and result notification.

A phone number alone is not sufficient to activate the Cloud API. Production delivery remains disabled until Meta onboarding, webhook verification, approved templates, parent consent and a successful test are complete.

## Rollout gates

Do not enable production sends until database migrations are reconciled with the live Supabase migration history, tenant/RLS tests pass, the school's sender is verified, templates are approved, and an authorised school administrator completes the test.