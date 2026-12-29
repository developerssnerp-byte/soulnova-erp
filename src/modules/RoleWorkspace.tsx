import { useMemo, useState } from 'react'
import { BookOpen, Bus, CalendarDays, ClipboardCheck, FileText, GraduationCap, MessageSquare, Settings, Users, Wallet } from 'lucide-react'
import type { SoulNovaRole, SoulNovaModule } from '../auth/access-control'
import { ROLE_GRANTS } from '../auth/access-control'

type Props = { role: Exclude<SoulNovaRole, 'super_admin'>; fullName: string; schoolId: string | null; email: string }
const moduleLabels: Record<SoulNovaModule, string> = {
  dashboard: 'Dashboard', school_management: 'School management', user_management: 'Users',
  roles_permissions: 'Roles & permissions', student_management: 'Students', staff_management: 'Staff',
  academic_management: 'Academics', finance_management: 'Finance', hr_payroll: 'HR & leave',
  transport_management: 'Transport', library_management: 'Library', inventory_management: 'Inventory',
  communication: 'Communication', reports_analytics: 'Reports', security_audit: 'Security & audit',
  system_settings: 'Settings', integrations: 'Integrations', backup_restore: 'Backup & restore',
}
const moduleIcons: Partial<Record<SoulNovaModule, typeof GraduationCap>> = {
  student_management: Users, academic_management: GraduationCap, finance_management: Wallet,
  hr_payroll: ClipboardCheck, transport_management: Bus, library_management: BookOpen,
  communication: MessageSquare, reports_analytics: FileText, dashboard: CalendarDays,
}
const descriptions: Record<SoulNovaRole, string> = {
  super_admin: 'Platform administration',
  school_admin: 'Manage your school operations, people and settings.',
  principal: 'Monitor academics, staff and school performance.',
  accountant: 'Manage school fee records and financial operations.',
  hr_manager: 'Manage staff records, attendance and leave workflows.',
  teacher: 'Access your classes, attendance and learning activities.',
  student: 'View your learning, timetable and academic progress.',
  parent: 'Follow your child’s attendance, learning and school updates.',
  librarian: 'Manage the library catalogue and circulation.',
  transport_manager: 'Manage routes, vehicles and student assignments.',
}
export default function RoleWorkspace({ role, fullName, schoolId, email }: Props) {
  const [active, setActive] = useState<SoulNovaModule>('dashboard')
  const modules = useMemo(() => Object.keys(ROLE_GRANTS[role]).filter(key => ROLE_GRANTS[role][key as SoulNovaModule]?.includes('view')) as SoulNovaModule[], [role])
  const title = moduleLabels[active]
  const Icon = moduleIcons[active] ?? Settings
  return <main className="role-workspace">
    <header className="role-workspace-header"><div><p className="auth-eyebrow">SOULNOVA / {role.replaceAll('_', ' ').toUpperCase()}</p><h1>{title}</h1><p>{descriptions[role]}</p></div><div className="role-user"><strong>{fullName}</strong><span>{email}</span></div></header>
    <div className="role-workspace-layout">
      <nav className="role-workspace-nav" aria-label="Your workspace modules">{modules.map(key => {const ItemIcon=moduleIcons[key]??Settings;return <button key={key} className={active===key?'selected':''} onClick={()=>setActive(key)}><ItemIcon size={17}/>{moduleLabels[key]}</button>})}</nav>
      <section className="role-workspace-content"><div className="role-module-icon"><Icon size={23}/></div><h2>{active==='dashboard'?'Welcome to your SoulNova workspace':title}</h2><p>{active==='dashboard'?descriptions[role]:`The ${title.toLowerCase()} workspace is assigned to your ${role.replaceAll('_',' ')} role.`}</p><div className="role-module-notice"><strong>Workspace connection status</strong><span>This role-specific route and permission-filtered navigation are now present. The operational screens, Supabase queries, and write actions for this module are still being implemented; no sample data is presented as live school data.</span></div><div className="role-context"><span>Signed in as</span><strong>{email}</strong><span>School scope</span><strong>{schoolId ?? 'Not assigned — contact your school administrator'}</strong></div></section>
    </div>
  </main>
}
