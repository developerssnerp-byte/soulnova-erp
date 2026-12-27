# Supabase setup and security checklist

This repository contains the initial SoulNova tenant schema at
`supabase/migrations/0001_initial_tenant_schema.sql`.

## Before applying
1. Create a dedicated Supabase project for development.
2. Review the migration with the project owner and apply it to the development project first.
3. Keep production and development projects separate.
4. Configure frontend environment variables only with the Supabase project URL and anon/publishable key.
5. Never put the service-role key in frontend code, Vite variables, GitHub commits, or chat.

## First platform administrator
Do not allow public sign-up to choose or assign the `super_admin` role.
Provision the first Super Admin through a trusted, server-side administrative process after verifying the owner. Set the profile role and account status from that trusted process only.

## Important implementation notes
- School users must receive a `school_id` from a trusted invitation/provisioning flow.
- Never trust a school ID or role supplied by a browser form.
- The migration intentionally does not grant browser clients write access to profiles or audit logs.
- Add server-side provisioning functions and audit-log insertion before enabling school creation in production.
- Add RLS policies for each new school-owned table before exposing it to the client.
- Test cross-school reads and writes using two separate test school accounts.
- Test suspended accounts, disabled modules, and every role/action combination.
- Use a development project first; do not apply unreviewed migrations directly to production.

## Current scope
The migration creates the initial schools, profiles, school_modules, and audit_logs tables with tenant-scoped read policies. It is a security foundation, not a complete production-ready ERP database or authentication flow.
