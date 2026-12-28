import { useState } from 'react'
import SchoolRegistrationWizard from './schools/SchoolRegistrationWizard'
import UserDirectory from './users/UserDirectory'
import SchoolDirectory from './schools/SchoolDirectory'
import PlatformOperations from './admin/PlatformOperations'
import { PlatformDepartmentWorkspace } from './workflows/OperationalWorkspaces'
import { useSuperAdminOverview } from './dashboard/useSuperAdminOverview'
import { supabase } from './lib/supabase'
import {
  Bell, BookOpen, Bus, CalendarDays, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, CreditCard, GraduationCap, LayoutDashboard,
  LifeBuoy, Menu, MoreHorizontal, Search, Settings, ShieldCheck, School,
  Users, Wallet, X, ArrowUpRight, ArrowDownRight, Plus,
  Building2, FileText, UserRound, SlidersHorizontal, LogOut
} from 'lucide-react'

const navigation = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Schools', icon: School },
  { label: 'Subscriptions', icon: CreditCard },
  { label: 'Users & Roles', icon: Users },
  { label: 'Modules', icon: SlidersHorizontal },
  { label: 'Academics', icon: GraduationCap },
  { label: 'Finance', icon: Wallet },
  { label: 'HR & Payroll', icon: UserRound },
  { label: 'Transport', icon: Bus },
  { label: 'Library', icon: BookOpen },
  { label: 'Communication', icon: Bell },
  { label: 'Reports', icon: FileText },
  { label: 'Security & Audit', icon: ShieldCheck },
]

export default function App({ fullName = 'Super Admin', initialSection = 'Overview' }: { fullName?: string; initialSection?: string }) {
  const [active, setActive] = useState(initialSection)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [showSchoolWizard, setShowSchoolWizard] = useState(false)
  const overview = useSuperAdminOverview()
  const metrics = [
    { label: 'Total schools', value: overview.totalSchools?.toLocaleString('en-IN') ?? '—', change: 'Live', positive: true, note: 'from database', icon: School },
    { label: 'Active schools', value: overview.activeSchools?.toLocaleString('en-IN') ?? '—', change: 'Live', positive: true, note: 'verified schools', icon: GraduationCap },
    { label: 'Pending verification', value: overview.pendingSchools?.toLocaleString('en-IN') ?? '—', change: 'Live', positive: true, note: 'awaiting review', icon: Wallet },
    { label: 'Active staff', value: overview.activeStaff?.toLocaleString('en-IN') ?? '—', change: 'Live', positive: true, note: 'active staff profiles', icon: Users },
  ]
  const schools = overview.recentSchools.map(s => ({
    id: s.id,
    name: s.display_name || s.official_name,
    location: [s.city, s.state].filter(Boolean).join(', ') || 'Location not provided',
    plan: s.subscription_plan,
    created: new Date(s.created_at).toLocaleDateString('en-IN'),
    status: s.school_status === 'Pending Verification' ? 'Pending' : s.school_status,
    initials: (s.display_name || s.official_name).split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(),
    tone: 'blue',
  }))
  const filteredSchools = schools.filter(s => s.name.toLowerCase().includes(query.toLowerCase()))

  const roleModules = [
    { number: '01', label: 'Super Admin', description: 'Platform control, schools, access and system settings', icon: ShieldCheck, target: 'Overview' },
    { number: '02', label: 'School Admin', description: 'School profile, users, admissions and operations', icon: School, target: 'Schools' },
    { number: '03', label: 'Principal', description: 'Academic oversight, attendance and school reports', icon: GraduationCap, target: 'Academics' },
    { number: '04', label: 'Accountant', description: 'Fee collection, invoices and financial records', icon: Wallet, target: 'Finance' },
    { number: '05', label: 'HR Manager', description: 'Staff directory, HR records and payroll', icon: UserRound, target: 'HR & Payroll' },
    { number: '06', label: 'Teacher', description: 'Classes, subjects, attendance and examinations', icon: BookOpen, target: 'Academics' },
    { number: '07', label: 'Student', description: 'Student profiles, learning and results access', icon: GraduationCap, target: 'Users & Roles' },
    { number: '08', label: 'Parent', description: 'Linked children, notices and parent access', icon: Users, target: 'Users & Roles' },
    { number: '09', label: 'Librarian', description: 'Library catalogue and circulation operations', icon: BookOpen, target: 'Library' },
    { number: '10', label: 'Transport Manager', description: 'Routes, vehicles and transport operations', icon: Bus, target: 'Transport' },
  ]

  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          
          <div><div className="brand-name">SoulNova</div><div className="brand-caption">SCHOOL ECOSYSTEM</div></div>
          <button className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18}/></button>
        </div>
        <div className="workspace"><div className="workspace-icon"><Building2 size={17}/></div><div className="workspace-copy"><strong>Platform workspace</strong><span>Super Admin</span></div><ChevronDown size={15}/></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(item => { const Icon = item.icon; return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileOpen(false) }}><Icon size={18}/><span>{item.label}</span>{item.label === 'Schools' && <span className="nav-count">{overview.totalSchools ?? 0}</span>}</button> })}
        </nav>
        <div className="nav-label nav-label-bottom">PREFERENCES</div>
        <nav className="nav-list">
          <button className={`nav-item ${active === 'Settings' ? 'active' : ''}`} onClick={() => setActive('Settings')}><Settings size={18}/><span>Settings</span></button>
          <button className="nav-item" onClick={() => setActive('Help & support')}><CircleHelp size={18}/><span>Help & support</span></button>
        </nav>
        <div className="sidebar-footer"><div className="support-icon"><LifeBuoy size={17}/></div><div><strong>Need a hand?</strong><span>Visit our help centre</span></div><ArrowUpRight size={15}/></div>
        <div className="profile-mini"><div className="avatar avatar-blue">{fullName.slice(0,1).toUpperCase()}</div><div className="profile-copy"><strong>{fullName}</strong><span>Super Administrator</span></div><MoreHorizontal size={19}/></div>
      </aside>

      {showSchoolWizard && <SchoolRegistrationWizard onClose={() => setShowSchoolWizard(false)} />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>{active}</strong></div></div>
          <div className="topbar-actions"><label className="global-search"><Search size={16}/><input placeholder="Search anything..." aria-label="Search"/><kbd>⌘ K</kbd></label><button className="icon-button notification-button" aria-label="Notifications"><Bell size={19}/><i/></button><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => void supabase?.auth.signOut()}><LogOut size={18}/></button><div className="top-avatar">{fullName.slice(0,1).toUpperCase()}</div></div>
        </header>
        <div className="page-content">{active === 'Users & Roles' ? <UserDirectory /> : active === 'Schools' ? <SchoolDirectory /> : active === 'Modules' ? <PlatformOperations section="modules"/> : active === 'Subscriptions' ? <PlatformOperations section="subscriptions"/> : active === 'Security & Audit' ? <PlatformOperations section="audit"/> : active === 'Academics' ? <PlatformDepartmentWorkspace section="academics" fullName={fullName}/> : active === 'Finance' ? <PlatformDepartmentWorkspace section="finance" fullName={fullName}/> : active === 'HR & Payroll' ? <PlatformDepartmentWorkspace section="hr" fullName={fullName}/> : active === 'Transport' ? <PlatformDepartmentWorkspace section="transport" fullName={fullName}/> : active === 'Library' ? <PlatformDepartmentWorkspace section="library" fullName={fullName}/> : active === 'Communication' ? <PlatformDepartmentWorkspace section="communication" fullName={fullName}/> : active === 'Reports' ? <PlatformDepartmentWorkspace section="reports" fullName={fullName}/> : active === 'Overview' ? <>
          <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> PLATFORM OVERVIEW</div><h1>Good morning, Admin <span>✦</span></h1><p>Here’s what’s happening across your school ecosystem today.</p></div><div className="welcome-actions"><button className="secondary-button"><CalendarDays size={16}/> Last 30 days <ChevronDown size={14}/></button><button className="primary-button" onClick={() => setShowSchoolWizard(true)}><Plus size={17}/> Add new school</button></div></div>
          {overview.error && <div className="empty-state" role="alert">Could not load live overview: {overview.error}</div>}
          <section className="metric-grid" aria-label="Platform metrics">
            {metrics.map(m => { const Icon = m.icon; return <article className="metric-card" key={m.label}><div className="metric-top"><span>{m.label}</span><div className="metric-icon"><Icon size={18}/></div></div><div className="metric-value">{m.value}</div><div className="metric-foot"><span className={m.positive ? 'trend-up' : 'trend-down'}>{m.positive ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {m.change}</span><span>{m.note}</span></div></article> })}
          </section>
          <section className="panel role-modules-panel">
            <div className="panel-heading">
              <div><h2>All 10 SoulNova modules</h2><p>One Super Admin workspace to oversee every role and department.</p></div>
              <span className="module-count">10 MODULES</span>
            </div>
            <div className="role-module-grid">
              {roleModules.map(module => { const Icon = module.icon; return <article className="role-module-card" key={module.number}>
                <div className="role-module-top"><span>{module.number}</span><div className="role-module-icon"><Icon size={18}/></div></div>
                <h3>{module.label}</h3><p>{module.description}</p>
                <button className="role-module-link" onClick={() => setActive(module.target)}>View in workspace <ArrowUpRight size={14}/></button>
              </article> })}
            </div>
          </section>
          <section className="middle-grid">
            <article className="panel revenue-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><p>Subscription revenue across all schools</p></div></div><div className="empty-state">Revenue reporting will appear here when subscription billing and payment records are connected.</div></article>
            <article className="panel distribution-panel"><div className="panel-heading"><div><h2>School distribution</h2><p>Schools by subscription plan</p></div></div><div className="donut-wrap"><div className="donut"><div className="donut-inner"><strong>{overview.totalSchools ?? "—"}</strong><span>Total schools</span></div></div></div><div className="empty-state">Plan breakdown will appear after subscription analytics are added.</div></article>
          </section>
          <section className="panel schools-panel"><div className="panel-heading schools-heading"><div><h2>Recently added schools</h2><p>Keep track of the latest schools joining SoulNova</p></div><button className="text-button" onClick={() => setActive('Schools')}>View all schools <ArrowUpRight size={15}/></button></div><div className="table-toolbar"><label className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search schools..."/></label><button className="filter-button"><SlidersHorizontal size={15}/> Filters</button></div><div className="table-scroll"><table><thead><tr><th>SCHOOL NAME</th><th>PLAN</th><th>CREATED</th><th>STATUS</th><th/></tr></thead><tbody>{filteredSchools.map(s=><tr key={s.id}><td><div className="school-cell"><div className={`school-avatar ${s.tone}`}>{s.initials}</div><div><strong>{s.name}</strong><span>{s.location}</span></div></div></td><td><span className="plan-pill">{s.plan}</span></td><td className="student-count">{s.created}</td><td><span className={`status-pill ${s.status.toLowerCase()}`}><i/>{s.status}</span></td><td><button className="dots-button" aria-label={`More options for ${s.name}`}><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table>{filteredSchools.length===0 && <div className="empty-state">No schools match your search.</div>}</div><div className="table-bottom"><span>Showing <strong>{filteredSchools.length}</strong> of <strong>{overview.totalSchools ?? 0}</strong> schools</span><div><button className="page-arrow" aria-label="Previous page"><ChevronLeft size={16}/></button><button className="page-number">1</button><button className="page-arrow" aria-label="Next page"><ChevronRight size={16}/></button></div></div></section>
          <footer className="footer"><span>© 2026 SoulNova Technologies</span><span><i className="live-dot"/> All systems operational</span><span>Made for better schools <span className="heart">♥</span></span></footer>
        </> : <section className="panel admissions-panel" role="status"><div className="panel-heading"><div><div className="auth-eyebrow">SOULNOVA • PLATFORM WORKSPACE</div><h2>{active}</h2><p>This section is not yet connected to a secure platform-wide workspace.</p></div></div><div className="empty-state">Your Super Admin account can manage schools, users, modules, subscriptions and audit records here. School-level academic, finance, HR, transport, library and communication records remain protected by each school’s access policies. A dedicated cross-school administration workflow must be implemented before these records can be displayed or changed here.</div><button className="secondary-button" onClick={() => setActive('Overview')}>Return to overview</button></section>}
        </div>
      </main>
    </div>
  )
}