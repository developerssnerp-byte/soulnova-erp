# SoulNova production migration reconciliation

This note records the comparison between the repository migration source and the active Supabase project's migration history.

## Production history

The production project reports 37 migration records:
- `0002_school_registration_details` and `0003` through `0037`.
- One additional record named `soul_security_function_hardening`.

## Repository source

- The repository contains `0001_initial_tenant_schema.sql`, but production's migration history has no matching `0001` record. Treat it as a historical baseline; do not apply it to the active project.
- Source files `0002` through `0035` are present.
- Source files `0036_whatsapp_rls_access_policies.sql` and `0037_explicit_deny_client_phone_codes.sql` were reconstructed from the live production policy catalog and added to this branch. The live project already records both as applied. These files are for source reconciliation and must not be applied again to production.
- The source file for the applied `soul_security_function_hardening` migration was not found on the available branches. The current live definitions of the private role/school helper functions were inspected, but the exact historical migration text could not be recovered. Do not invent or re-apply a guessed migration.

## Live database security snapshot

At the time of inspection:
- 43 public tables were present.
- All 43 had row-level security enabled.
- 105 public RLS policies were present.
- `private.current_soul_role()` and `private.current_soul_school()` are SECURITY DEFINER functions with an empty `search_path`.

The database currently has one school and one profile, with no student, staff, attendance, transport, library-loan, homework or messaging operational records. Cross-role and cross-school acceptance tests therefore cannot be completed against representative live accounts without provisioning test users and records. No synthetic production data was created.

## Do not auto-fix advisor warnings

The advisor reports unindexed foreign keys, multiple permissive policies, RLS init-plan warnings and unused indexes. These require workload-aware review and regression tests; dropping indexes or rewriting policies blindly could change authorization semantics. The separate leaked-password-protection warning requires an Auth security setting change in the Supabase Dashboard, which is not exposed by the connected database tools used for this pass.
