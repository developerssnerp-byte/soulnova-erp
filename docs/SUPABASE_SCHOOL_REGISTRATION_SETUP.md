# SoulNova Super Admin and school registration setup

This change adds a protected Super Admin sign-in, a server-validated school registration endpoint, and persistence for school registration details.

## 1. Configure the frontend

Set these variables in the local `.env.local` file and in the deployment platform's environment settings:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Use only the publishable key in browser-facing variables. Never add the Supabase service-role key to a `VITE_*` variable or frontend source file.

## 2. Apply the database migrations

In the Supabase SQL Editor, review and apply these files in order, once each:

1. `supabase/migrations/0001_initial_tenant_schema.sql`
2. `supabase/migrations/0002_school_registration_details.sql`

The first migration establishes the tenant tables and row-level security policies. The second adds the additional school registration fields and School Admin phone field. Do not re-run the first migration on an already initialized project because policy creation is not intended as a repeatable setup operation.

## 3. Deploy the registration Edge Function

From the repository root, with the Supabase CLI authenticated and linked to the correct project:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy register-school
```

The function uses Supabase's server-side `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` environment values. The service-role key stays inside the Edge Function runtime and is never sent to the browser.

Set the app URL so the School Admin invitation returns to the deployed application:

```bash
supabase secrets set APP_URL=https://YOUR_APP_DOMAIN
supabase secrets set APP_ORIGIN=https://YOUR_APP_DOMAIN
```

For local development, set `APP_URL` and `APP_ORIGIN` to the local Vite origin if invitation redirects are being tested locally.

## 4. Provision the first Super Admin

The first platform owner must be provisioned through a trusted administrative process; public self-registration is intentionally not provided.

1. In Supabase Dashboard → Authentication → Users, create the platform owner's Auth user.
2. Copy that Auth user's UUID.
3. In Supabase SQL Editor, run the following after replacing the UUID and display name:

```sql
insert into public.profiles (id, school_id, full_name, role, account_status)
values ('AUTH_USER_UUID', null, 'SoulNova Platform Owner', 'super_admin', 'active')
on conflict (id) do update
set school_id = null,
    full_name = excluded.full_name,
    role = 'super_admin',
    account_status = 'active';
```

Use the same email and password for the Super Admin sign-in screen. Do not assign the `super_admin` role to school users.

## 5. Verify school registration

1. Open the application and sign in with the provisioned Super Admin account.
2. Select **Add new school**.
3. Complete all six wizard steps and submit.
4. Confirm that a school row and its selected `school_modules` rows exist in Supabase.
5. Confirm that the School Admin receives an invitation email.
6. Confirm that the new school has status `Pending Verification` and the invited profile remains `invitation_pending` until activation.

The Edge Function independently checks the caller's Auth session and active `super_admin` profile before creating records. It validates the submitted fields, creates the school and module records, invites the School Admin, creates the pending profile, and writes an audit event. If a required step fails, it attempts to remove the partially created school and invited user.

## Security notes

- Never expose the service-role key in frontend code, GitHub files, or browser environment variables.
- Keep RLS enabled. The browser must not be granted direct write access to platform profiles or audit logs.
- School roles must always be scoped to their assigned `school_id`.
- Test invitations with a controlled email address before onboarding real schools.
