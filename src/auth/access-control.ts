export const SOULNOVA_ROLES = [
  'super_admin',
  'school_admin',
  'principal',
  'accountant',
  'hr_manager',
  'teacher',
  'student',
  'parent',
  'librarian',
  'transport_manager',
] as const

export type SoulNovaRole = (typeof SOULNOVA_ROLES)[number]

export const SOULNOVA_MODULES = [
  'dashboard',
  'school_management',
  'user_management',
  'roles_permissions',
  'student_management',
  'staff_management',
  'academic_management',
  'finance_management',
  'hr_payroll',
  'transport_management',
  'library_management',
  'inventory_management',
  'communication',
  'reports_analytics',
  'security_audit',
  'system_settings',
  'integrations',
  'backup_restore',
] as const

export type SoulNovaModule = (typeof SOULNOVA_MODULES)[number]
export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'export'
  | 'assign_roles'
  | 'configure'

type ModuleGrants = Partial<Record<SoulNovaModule, readonly PermissionAction[]>>

const allActions: readonly PermissionAction[] = [
  'view', 'create', 'edit', 'delete', 'approve', 'export', 'assign_roles', 'configure',
]
const viewOnly: readonly PermissionAction[] = ['view']
const manage: readonly PermissionAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'export']
const teach: readonly PermissionAction[] = ['view', 'create', 'edit', 'export']

/**
 * UI permission defaults only. The API/database must enforce the same rules
 * independently; never rely on client-side checks for tenant isolation.
 */
export const ROLE_GRANTS: Record<SoulNovaRole, ModuleGrants> = {
  super_admin: Object.fromEntries(SOULNOVA_MODULES.map((module) => [module, allActions])) as ModuleGrants,
  school_admin: {
    dashboard: viewOnly, school_management: manage, user_management: manage,
    roles_permissions: ['view', 'create', 'edit', 'assign_roles'],
    student_management: manage, staff_management: manage, academic_management: manage,
    finance_management: manage, hr_payroll: manage, transport_management: manage,
    library_management: manage, inventory_management: manage, communication: manage,
    reports_analytics: ['view', 'export'], security_audit: viewOnly,
    system_settings: ['view', 'edit', 'configure'], integrations: ['view', 'configure'],
    backup_restore: viewOnly,
  },
  principal: {
    dashboard: viewOnly, student_management: ['view', 'create', 'edit', 'approve', 'export'],
    staff_management: ['view', 'create', 'edit', 'approve', 'export'],
    academic_management: manage, finance_management: viewOnly, hr_payroll: viewOnly,
    transport_management: viewOnly, library_management: viewOnly, communication: manage,
    reports_analytics: ['view', 'export'], security_audit: viewOnly,
  },
  accountant: {
    dashboard: viewOnly, student_management: viewOnly,
    finance_management: manage, communication: viewOnly,
    reports_analytics: ['view', 'export'],
  },
  hr_manager: {
    dashboard: viewOnly, staff_management: manage, hr_payroll: manage,
    communication: viewOnly, reports_analytics: ['view', 'export'],
  },
  teacher: {
    dashboard: viewOnly, student_management: ['view', 'edit'],
    academic_management: teach, communication: ['view', 'create'],
    reports_analytics: viewOnly,
  },
  student: {
    dashboard: viewOnly, academic_management: viewOnly,
    library_management: viewOnly, communication: viewOnly,
  },
  parent: {
    dashboard: viewOnly, student_management: viewOnly,
    academic_management: viewOnly, finance_management: viewOnly,
    transport_management: viewOnly, communication: viewOnly,
  },
  librarian: {
    dashboard: viewOnly, student_management: viewOnly,
    library_management: manage, inventory_management: ['view', 'create', 'edit'],
    communication: viewOnly, reports_analytics: viewOnly,
  },
  transport_manager: {
    dashboard: viewOnly, student_management: viewOnly,
    transport_management: manage, communication: ['view', 'create', 'edit'],
    reports_analytics: viewOnly,
  },
}

export interface AccessContext {
  role: SoulNovaRole
  /** School assigned to the signed-in user; null only for platform-level users. */
  schoolId: string | null
}

export interface AccessRequest {
  module: SoulNovaModule
  action: PermissionAction
  /** School whose data is being accessed. Required for every school-scoped request. */
  targetSchoolId: string
  /** Modules enabled by this school subscription/configuration. */
  enabledModules: readonly SoulNovaModule[]
}

/**
 * Evaluates UI access with deny-by-default tenant and module checks.
 * Repeat all checks in trusted server code and PostgreSQL RLS policies.
 */
export function canAccess(context: AccessContext, request: AccessRequest): boolean {
  if (!request.targetSchoolId) return false

  if (context.role === 'super_admin') {
    return (ROLE_GRANTS.super_admin[request.module] ?? []).includes(request.action)
  }

  if (!context.schoolId || context.schoolId !== request.targetSchoolId) return false
  if (!request.enabledModules.includes(request.module)) return false

  const grants = ROLE_GRANTS[context.role][request.module] ?? []
  return grants.includes(request.action)
}
