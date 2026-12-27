# SoulNova Product Specification

## Product overview

SoulNova is a multi-school school ERP platform. Each school operates within its own isolated data boundary. The platform Super Admin manages the overall service; school-level users operate only within their assigned school.

## Initial roles

| Role | Scope |
|---|---|
| Super Admin | Platform-wide administration and school onboarding |
| School Admin | Administration of the assigned school |
| Principal / Vice Principal | Academic and operational oversight within the school |
| Accountant | Fees, billing, receipts, expenses, and finance reports |
| HR Manager | Staff records, attendance, leave, and payroll workflows |
| Teacher | Assigned classes, subjects, attendance, assessments, and communication |
| Student | Own timetable, learning information, attendance, and permitted records |
| Parent | Linked child or children and their permitted school information |
| Librarian | Library catalog, circulation, and library reports |
| Transport Manager | Routes, vehicles, drivers, assignments, and transport operations |

## Permission model

Permissions must be enforced by the backend and database policies, not merely by hiding interface controls. Actions to model include View, Create, Edit, Delete, Approve, Export, Assign Roles, and Configure Settings. A user may act only within the scope of their role and school assignment.

## Planned modules

- Dashboard Management
- School Management
- User Management
- Roles and Permissions
- Student Management
- Teacher and Staff Management
- Academic Management
- Finance Management
- HR and Payroll
- Transport Management
- Library Management
- Inventory Management
- Communication Management
- Reports and Analytics
- Security and Audit Logs
- System Settings
- Integrations
- Backup and Restore

Modules may be enabled per school according to its needs. For example, a school without a dedicated HR department still needs a clearly assigned, authorized staff-management owner; the absence of an HR Manager role must not create an access-control gap.

## Security requirements

- Use tenant-aware database design and strict row-level security for school data.
- Validate authorization on every sensitive API and database operation.
- Do not trust client-supplied school identifiers without checking membership.
- Keep service-role keys and other privileged secrets server-side.
- Never commit environment files or credentials.
- Use MFA for privileged accounts where supported.
- Require confirmation for permanent deletion and audit important changes.
- Provide secure password reset and session management.
- Restrict access to sensitive student, staff, and financial information.
- Back up data and periodically test restoration.
- Test cross-school access denial before production.

## UX and accessibility principles

- Responsive layouts for mobile, tablet, and desktop.
- Clear visual hierarchy, consistent patterns, and accessible contrast.
- Recognition over recall, progressive disclosure, and clear feedback.
- Prevent errors where possible and provide understandable recovery paths.
- Use proximity, similarity, continuity, closure, figure-ground, common region, and alignment to organize interfaces.
- Validate workflows with real users before release.

## Delivery principles

Build incrementally. Each module must have defined requirements, role permissions, validation, error handling, and tests before it is considered complete. Automated checks may run on every change; production releases and destructive database changes require explicit approval.