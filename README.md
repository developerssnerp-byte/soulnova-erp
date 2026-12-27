# SoulNova ERP

A multi-school ERP platform for managing academics, people, finance, transport, library operations, communication, and reporting with secure role-based access.

## Project status

Stage: Foundation setup
Repository: https://github.com/developerssnerp-byte/soulnova-erp

This project is being built from zero in small, verifiable steps. Features will be implemented after requirements, access rules, and tests are defined.

## Initial user roles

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

## Planned technology

- Frontend: React, TypeScript, Vite, Tailwind CSS
- Database, authentication, and storage: Supabase
- Source control and automation: GitHub and GitHub Actions
- Hosting: Render

## Security principles

- Enforce school-level data isolation in backend policies, not only in the user interface.
- Apply least-privilege permissions to every role.
- Never commit .env files, passwords, access tokens, or service-role keys.
- Keep privileged secrets on trusted server-side services only.
- Audit sensitive changes and test authorization boundaries before release.
- Back up production data and verify that restoration works.

## Development approach

1. Define requirements and role permissions.
2. Create the application scaffold.
3. Configure Supabase authentication, schema, and row-level security.
4. Build modules incrementally with tests.
5. Add CI checks and deployment after the application scripts exist.
6. Verify staging before production releases.

Product requirements will be documented in docs/PRODUCT_SPEC.md.