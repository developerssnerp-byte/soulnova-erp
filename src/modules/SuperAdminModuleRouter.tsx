import { ArrowRight, BookOpen, Bus, ClipboardList, FileText, GraduationCap, LockKeyhole, Settings, ShieldCheck, Users, Wallet } from 'lucide-react'

type Props = { active: string }

const moduleDetails: Record<string, { title: string; description: string; icon: typeof ShieldCheck; capabilities: string[]; phase: string }> = {
  Schools: { title: 'School management', description: 'Register, review and manage schools across the SoulNova platform.', icon: GraduationCap, phase: 'Registration foundation exists; approval and lifecycle workflows remain to be implemented.', capabilities: ['School registration and profile review', 'Verification and activation workflow', 'School status and configuration', 'School-scoped administrator assignment'] },
  Subscriptions: { title: 'Subscriptions', description: 'Subscription billing is intentionally postponed for a later release.', icon: Wallet, phase: 'Deferred by product decision.', capabilities: ['No billing or payment gateway is active in this release.'] },
  'Users & Roles': { title: 'Users and roles', description: 'Manage platform identities and school-scoped role assignments.', icon: Users, phase: 'Role definitions and login profile lookup exist; user lifecycle management remains to be implemented.', capabilities: ['Invite and deactivate users', 'Assign roles within an authorized school', 'Review account status and invitations', 'Audit permission changes'] },
  Modules: { title: 'Module configuration', description: 'Control which ERP modules are enabled for each school.', icon: Settings, phase: 'School-level module entitlement UI and persistence remain to be implemented.', capabilities: ['Enable or disable school modules', 'Configure school-specific options', 'Review module availability'] },
  Academics: { title: 'Academic management', description: 'Academic years, classes, sections, subjects, timetables, attendance, exams and report cards.', icon: BookOpen, phase: 'Academic workflows remain to be implemented.', capabilities: ['Academic year and class setup', 'Timetable and subject allocation', 'Attendance and homework', 'Exams, marks and detailed report cards'] },
  Finance: { title: 'Finance management', description: 'School fee operations, receipts, expenses and financial reporting.', icon: Wallet, phase: 'School finance workflows remain to be implemented. Platform subscription billing is excluded.', capabilities: ['Fee structures and student dues', 'Receipts and payment records', 'Expenses and approvals', 'Financial reports and exports'] },
  'HR & Payroll': { title: 'HR and staff management', description: 'Staff records, attendance, leave and payroll workflows.', icon: ClipboardList, phase: 'HR workflows remain to be implemented. Payroll scope requires school policy configuration.', capabilities: ['Staff profiles and documents', 'Staff attendance', 'Leave requests and approvals', 'Payroll records and reports'] },
  Transport: { title: 'Transport management', description: 'Routes, stops, vehicles, drivers and student-to-route assignments.', icon: Bus, phase: 'Transport workflows remain to be implemented.', capabilities: ['Route and stop management', 'Vehicle and driver records', 'Student route assignments', 'Transport attendance and reports'] },
  Library: { title: 'Library management', description: 'Catalog, copies, circulation, reservations and overdue tracking.', icon: BookOpen, phase: 'Library circulation remains to be implemented.', capabilities: ['Book catalog and copy inventory', 'Issue and return transactions', 'Reservations and renewals', 'Overdue tracking and reports'] },
  Communication: { title: 'Communication centre', description: 'Parent-teacher messaging and official WhatsApp Business notifications.', icon: Users, phase: 'Messaging workflows and Meta WhatsApp Business configuration remain to be implemented.', capabilities: ['Parent-teacher conversations', 'Exam reminders and published result alerts', 'Immediate absence alerts', 'Consent, templates, delivery logs and retries'] },
  Reports: { title: 'Reports and analytics', description: 'Cross-school operational reports with permission-aware exports.', icon: FileText, phase: 'Reporting workflows remain to be implemented.', capabilities: ['School and enrollment reports', 'Attendance and academic reports', 'Staff and operational reports', 'Permission-controlled exports'] },
  'Security & Audit': { title: 'Security and audit', description: 'Review access, sensitive actions and platform security events.', icon: LockKeyhole, phase: 'Complete audit coverage and server-side enforcement remain to be implemented.', capabilities: ['Role and school-scope enforcement', 'Audit trail for sensitive changes', 'Session and account status review', 'Cross-school access protection'] },
  Settings: { title: 'Platform settings', description: 'Configure platform-wide preferences and integrations.', icon: Settings, phase: 'Settings management remains to be implemented.', capabilities: ['Platform identity and preferences', 'School defaults', 'Integration configuration', 'Operational controls'] },
  'Help & support': { title: 'Help and support', description: 'Support operations for SoulNova platform users.', icon: ShieldCheck, phase: 'Support workflows remain to be implemented.', capabilities: ['Support requests', 'Issue tracking', 'Knowledge base'] },
}

export default function SuperAdminModuleRouter({ active }: Props) {
  const detail = moduleDetails[active]
  if (!detail) return null
  const Icon = detail.icon
  return (
    <section className="module-route" aria-labelledby="module-route-title">
      <div className="module-route-heading">
        <div className="module-route-icon"><Icon size={22}/></div>
        <div><p className="eyebrow">SUPER ADMIN WORKSPACE / {active.toUpperCase()}</p><h1 id="module-route-title">{detail.title}</h1><p>{detail.description}</p></div>
      </div>
      <div className="module-route-status"><strong>Implementation status</strong><span>{detail.phase}</span></div>
      <div className="module-route-panel">
        <h2>Module scope</h2>
        <ul>{detail.capabilities.map(item => <li key={item}><ArrowRight size={15}/><span>{item}</span></li>)}</ul>
      </div>
      <p className="module-route-note">This page is a real navigation destination and an implementation tracker, not a claim that the listed operations are already available. Each workflow will be connected to authorized backend operations before being marked complete.</p>
    </section>
  )
}
