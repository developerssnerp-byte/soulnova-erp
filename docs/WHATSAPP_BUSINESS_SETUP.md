# SoulNova official WhatsApp Business Platform setup

SoulNova uses Meta's official WhatsApp Cloud API. It does not use WhatsApp Web automation.

## Supabase Edge Function secrets

Set these in Supabase Dashboard → Edge Functions → Secrets. Never place values in the frontend or Git:

- \`WHATSAPP_ACCESS_TOKEN\`: Meta system-user access token with WhatsApp messaging permissions.
- \`WHATSAPP_GRAPH_VERSION\`: supported Graph API version, for example the version enabled for the Meta app.
- \`WHATSAPP_OTP_PEPPER\`: long random secret used only to hash parent verification codes.
- \`WHATSAPP_APP_SECRET\`: Meta app secret used to validate webhook signatures.
- \`WHATSAPP_VERIFY_TOKEN\`: random webhook verification token chosen by the operator.
- \`APP_ORIGIN\`: exact SoulNova app origin used for browser CORS.

## Per-school connection

In Super Admin → Communication → WhatsApp Business notifications, select the school and enter its Meta Phone Number ID and WhatsApp Business Account ID. Enable the connection only after Meta has approved and linked the sender.

The Meta access token is shared as a server-side secret. School-specific sender IDs and templates remain scoped to the selected school.

## Required approved templates and parameters

Create and approve each template in the same WABA as the school's sender. Save the exact template name and language in SoulNova after Meta approval.

| Event | Template category | Body parameters |
|---|---|---|
| \`absence_alert\` | Utility | Student name, attendance date |
| \`result_published\` | Utility | Student name, exam name |
| \`exam_reminder\` | Utility | Student name, exam name, subject name, exam date |
| \`phone_verification\` | Authentication OTP with a URL/OTP button | One-time code |

For the Authentication template, use Meta's fixed OTP template format and OTP button. The send request supplies the code in the body and URL button parameters. Do not create a custom free-form authentication message.

## Parent consent and verification

Parents opt in from their Parent portal, enter an international E.164 phone number, and verify it with a short-lived one-time code. A parent can opt out at any time. Messages are queued only when consent is opted in and the phone is verified. The dispatcher rechecks consent before sending.

## Webhook

Configure the Meta app's WhatsApp webhook callback URL as:

\`https://uwqcwnqfypfkdafkfssy.supabase.co/functions/v1/whatsapp-webhook\`

Subscribe to the WhatsApp \`messages\` webhook field. Use the same \`WHATSAPP_VERIFY_TOKEN\` configured in Supabase. The endpoint validates \`X-Hub-Signature-256\` with \`WHATSAPP_APP_SECRET\` and records sent, delivered, read, and failed status updates.

## Scheduled dispatch requirement

The database automatically queues absence alerts when an attendance record becomes absent and result notifications when an exam changes to published. Exam reminders can be enqueued for scheduled exams by calling the secured \`whatsapp-dispatch\` action \`enqueue_exam_reminders\`.

The Super Admin screen can run the dispatcher manually. The repository also includes a GitHub Actions schedule that calls `whatsapp-dispatch` every five minutes using the `x-soulnova-scheduler-secret` header. The dispatcher checks this secret in constant time and restricts scheduler requests to queue/dispatch actions; normal user requests continue to require a valid Supabase user session. Deploy `whatsapp-dispatch` with gateway JWT verification disabled only because this in-function authentication is enforced, then set `WHATSAPP_SCHEDULER_SECRET` in Supabase Edge Function secrets and as a GitHub Actions repository secret. Scheduled automatic delivery remains inactive until both copies of the secret, the Meta secrets, school sender configuration and approved templates are in place. Do not expose the service-role key or WhatsApp token to the browser.
