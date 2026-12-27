# SoulNova access-control foundation

## Ten application roles

1. Super Admin — platform-wide administration.
2. School Admin — administration inside one assigned school.
3. Principal / Vice Principal — academic leadership and school oversight.
4. Accountant — finance and fee workflows.
5. HR Manager — staff records and payroll workflows.
6. Teacher — assigned class, attendance, assessment and learning workflows.
7. Student — own learning information and permitted school services.
8. Parent — linked child's permitted information and communication.
9. Librarian — library circulation and related inventory.
10. Transport Manager — transport routes, vehicles and assigned student transport records.

## Enforcement rules

- Access is denied by default.
- A non-Super-Admin user must have a school ID matching the school being accessed.
- A school-scoped module must be enabled for that school before a non-Super-Admin can use it.
- The role must have the requested action on the requested module.
- A school does not need to enable HR & Payroll. The School Admin can delegate permitted staff-management tasks through explicit role grants; the HR Manager role is not mandatory.
- Parent and student access must be further restricted to records linked to the authenticated account. The current helper does not establish those record relationships.
- Sensitive actions (role assignment, approvals, exports, deletes, configuration and financial changes) require server-side authorization and audit logging.

## Important implementation boundary

`src/auth/access-control.ts` is a typed frontend access-control foundation for navigation and UI affordances. It is **not** a security boundary. Before production, implement equivalent checks in trusted API/server code and PostgreSQL Row Level Security (RLS), derive identity from verified sessions, and test cross-school access attempts. Never trust a school ID supplied only by the browser.

The default grants are a starting policy and must be reviewed with real school workflows before production use.
