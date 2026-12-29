# SoulNova ERP

SoulNova is a multi-school ERP platform for academics, admissions, attendance, finance, HR/payroll, transport, library operations, communication and reporting.

## Current development status

The project is in active development. The React/TypeScript web application, role-aware authentication, school workspaces, Supabase foundations and Capacitor Android build pipeline are in the repository.

Implemented development modules include:
- Super Admin school directory, overview and user directory
- School registration and audited user provisioning
- School Admin and Principal: admissions, academic years, classes, sections, subjects, teacher assignments, students, family links, attendance, timetable, exams, fee billing, reports and announcements
- Accountant: fee invoices and payment ledger
- HR Manager: staff directory and payroll foundation
- Teacher: assigned classes, attendance, timetable, exam mark entry and announcements
- Student and Parent: linked student records, fees, attendance, published exam results, timetable, library catalogue and announcements
- Librarian: book catalogue
- Transport Manager: routes and vehicle registry

Some areas remain foundations rather than complete production workflows. See the open development pull request and migration files before deploying.

## Technology

- Frontend: React, TypeScript, Vite
- Mobile shell: Capacitor Android
- Database and authentication: Supabase
- Source control and automation: GitHub and GitHub Actions
- Hosting target: Render (not yet deployed)

No n8n dependency is used.

## Roles

1. Super Admin
2. School Admin
3. Principal / Vice Principal
4. Accountant
5. HR Manager
6. Teacher
7. Student
8. Parent
9. Librarian
10. Transport Manager

## Local development

1. Install Node.js 22 or later.
2. Install dependencies with `npm install`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in a local `.env` file.
4. Run `npm run dev`.
5. Validate with `npm run lint`, `npm run typecheck` and `npm run build`.

Never commit `.env` files, passwords, access tokens, or service-role keys.

## GitHub Actions configuration

Add these repository settings before expecting a connected Android build:

- Repository secret `VITE_SUPABASE_PUBLISHABLE_KEY`: the Supabase project's publishable key.
- Repository secret `SUPABASE_ACCESS_TOKEN`: Supabase access token used by the manual Edge Function deployment workflow.
- Repository variable `SUPABASE_PROJECT_REF`: `uwqcwnqfypfkdafkfssy`.

The Android workflow deliberately fails if the publishable key is missing. It produces a debug APK for testing, not a signed production release.

## First Super Admin bootstrap

The live project currently has no active Super Admin profile. Create the initial Auth user in the Supabase Dashboard (Authentication → Users), then create the matching profile using that Auth user's UUID:

```sql
insert into public.profiles (id, school_id, full_name, role, account_status)
values ('<AUTH_USER_UUID>', null, '<PLATFORM_OWNER_NAME>', 'super_admin', 'active');
```

Replace both placeholders with the actual Auth user UUID and platform owner's name. Do not create a Super Admin by changing an ordinary school user's role.

## Database migration caution

The live Supabase project currently records only the school-registration and security-hardening migrations, while the base tenant schema exists without a matching recorded baseline. The newer academic and module migrations are in development and have **not** been applied to production. Reconcile migration history and verify the existing schema before deploying them.

## Security principles

- Enforce school-level data isolation in PostgreSQL RLS and trusted server functions, not only in the UI.
- Keep privileged service-role credentials on server-side services only.
- Validate role and school assignment on the server.
- Audit sensitive changes.
- Verify authorization boundaries and backups before production release.
- Do not enable school suspension/closure controls until the corresponding access-control migration has been safely deployed.

## CI and release

Pull requests run lint, TypeScript checks and a production web build. The Android workflow builds and uploads a debug APK artifact. A production Android release still requires a signing keystore and corresponding protected GitHub secrets, plus a final end-to-end test against a configured Supabase project.
