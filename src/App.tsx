import { useState } from 'react'
import SchoolRegistrationWizard from './schools/SchoolRegistrationWizard'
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
const metrics = [
  { label: 'Total schools', value: '248', change: '+12.8%', positive: true, note: 'vs. last month', icon: School },
  { label: 'Active students', value: '86,420', change: '+8.2%', positive: true, note: 'vs. last month', icon: GraduationCap },
  { label: 'Platform revenue', value: '₹18.6L', change: '+14.6%', positive: true, note: 'vs. last month', icon: Wallet },
  { label: 'Active staff', value: '5,284', change: '-2.4%', positive: false, note: 'vs. last month', icon: Users },
]
const schools = [
  { name: 'Greenfield International', location: 'Chennai, Tamil Nadu', plan: 'Enterprise', students: '2,840', status: 'Active', initials: 'GI', tone: 'blue' },
  { name: 'Oakridge Public School', location: 'Bengaluru, Karnataka', plan: 'Professional', students: '1,920', status: 'Active', initials: 'OP', tone: 'violet' },
  { name: 'Sunrise Academy', location: 'Coimbatore, Tamil Nadu', plan: 'Standard', students: '1,450', status: 'Pending', initials: 'SA', tone: 'amber' },
  { name: 'Riverdale Matriculation', location: 'Madurai, Tamil Nadu', plan: 'Professional', students: '2,110', status: 'Active', initials: 'RM', tone: 'green' },
]
const bars = [34, 48, 40, 62, 53, 72, 58, 80, 68, 88, 74, 96]

export default function App() {
  const [active, setActive] = useState('Overview')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [showSchoolWizard, setShowSchoolWizard] = useState(false)
  const filteredSchools = schools.filter(s => s.name.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">SN</div>
          <div><div className="brand-name">SoulNova</div><div className="brand-caption">SCHOOL ECOSYSTEM</div></div>
          <button className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18}/></button>
        </div>
        <div className="workspace"><div className="workspace-icon"><Building2 size={17}/></div><div className="workspace-copy"><strong>Platform workspace</strong><span>Super Admin</span></div><ChevronDown size={15}/></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(item => { const Icon = item.icon; return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileOpen(false) }}><Icon size={18}/><span>{item.label}</span>{item.label === 'Schools' && <span className="nav-count">248</span>}</button> })}
        </nav>
        <div className="nav-label nav-label-bottom">PREFERENCES</div>
        <nav className="nav-list">
          <button className={`nav-item ${active === 'Settings' ? 'active' : ''}`} onClick={() => setActive('Settings')}><Settings size={18}/><span>Settings</span></button>
          <button className="nav-item" onClick={() => setActive('Help & support')}><CircleHelp size={18}/><span>Help & support</span></button>
        </nav>
        <div className="sidebar-footer"><div className="support-icon"><LifeBuoy size={17}/></div><div><strong>Need a hand?</strong><span>Visit our help centre</span></div><ArrowUpRight size={15}/></div>
        <div className="profile-mini"><div className="avatar avatar-blue">SN</div><div className="profile-copy"><strong>SoulNova Owner</strong><span>Super Administrator</span></div><MoreHorizontal size={19}/></div>
      </aside>

      {showSchoolWizard && <SchoolRegistrationWizard onClose={() => setShowSchoolWizard(false)} />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>{active}</strong></div></div>
          <div className="topbar-actions"><label className="global-search"><Search size={16}/><input placeholder="Search anything..." aria-label="Search"/><kbd>⌘ K</kbd></label><button className="icon-button notification-button" aria-label="Notifications"><Bell size={19}/><i/></button><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => void supabase?.auth.signOut()}><LogOut size={18}/></button><div className="top-avatar">SN</div></div>
        </header>
        <div className="page-content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> PLATFORM OVERVIEW</div><h1>Good morning, Admin <span>✦</span></h1><p>Here’s what’s happening across your school ecosystem today.</p></div><div className="welcome-actions"><button className="secondary-button"><CalendarDays size={16}/> Last 30 days <ChevronDown size={14}/></button><button className="primary-button" onClick={() => setShowSchoolWizard(true)}><Plus size={17}/> Add new school</button></div></div>
          <section className="metric-grid" aria-label="Platform metrics">
            {metrics.map(m => { const Icon = m.icon; return <article className="metric-card" key={m.label}><div className="metric-top"><span>{m.label}</span><div className="metric-icon"><Icon size={18}/></div></div><div className="metric-value">{m.value}</div><div className="metric-foot"><span className={m.positive ? 'trend-up' : 'trend-down'}>{m.positive ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {m.change}</span><span>{m.note}</span></div></article> })}
          </section>
          <section className="middle-grid">
            <article className="panel revenue-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><p>Subscription revenue across all schools</p></div><button className="more-button">Monthly <ChevronDown size={14}/></button></div><div className="chart-summary"><strong>₹18,64,500</strong><span className="trend-up"><ArrowUpRight size={14}/> 14.6%</span><small>compared to previous period</small></div><div className="chart"><div className="chart-y"><span>20L</span><span>15L</span><span>10L</span><span>5L</span><span>0</span></div><div className="chart-main"><div className="grid-lines"><i/><i/><i/><i/><i/></div><div className="bars">{bars.map((h,i)=><div className="bar-column" key={i}><div className={i===11?'bar current':'bar'} style={{height:`${h}%`}}/></div>)}</div><div className="chart-x">{['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map(x=><span key={x}>{x}</span>)}</div></div></div></article>
            <article className="panel distribution-panel"><div className="panel-heading"><div><h2>School distribution</h2><p>Schools by subscription plan</p></div><button className="dots-button" aria-label="More options"><MoreHorizontal size={19}/></button></div><div className="donut-wrap"><div className="donut"><div className="donut-inner"><strong>248</strong><span>Total schools</span></div></div></div><div className="legend"><div><i className="legend-blue"/><span>Enterprise</span><strong>82 <small>33%</small></strong></div><div><i className="legend-purple"/><span>Professional</span><strong>104 <small>42%</small></strong></div><div><i className="legend-gray"/><span>Standard</span><strong>62 <small>25%</small></strong></div></div></article>
          </section>
          <section className="panel schools-panel"><div className="panel-heading schools-heading"><div><h2>Recently added schools</h2><p>Keep track of the latest schools joining SoulNova</p></div><button className="text-button" onClick={() => setActive('Schools')}>View all schools <ArrowUpRight size={15}/></button></div><div className="table-toolbar"><label className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search schools..."/></label><button className="filter-button"><SlidersHorizontal size={15}/> Filters</button></div><div className="table-scroll"><table><thead><tr><th>SCHOOL NAME</th><th>PLAN</th><th>STUDENTS</th><th>STATUS</th><th/></tr></thead><tbody>{filteredSchools.map(s=><tr key={s.name}><td><div className="school-cell"><div className={`school-avatar ${s.tone}`}>{s.initials}</div><div><strong>{s.name}</strong><span>{s.location}</span></div></div></td><td><span className="plan-pill">{s.plan}</span></td><td className="student-count">{s.students}</td><td><span className={`status-pill ${s.status.toLowerCase()}`}><i/>{s.status}</span></td><td><button className="dots-button" aria-label={`More options for ${s.name}`}><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table>{filteredSchools.length===0 && <div className="empty-state">No schools match your search.</div>}</div><div className="table-bottom"><span>Showing <strong>{filteredSchools.length}</strong> of <strong>248</strong> schools</span><div><button className="page-arrow" aria-label="Previous page"><ChevronLeft size={16}/></button><button className="page-number">1</button><button className="page-arrow" aria-label="Next page"><ChevronRight size={16}/></button></div></div></section>
          <footer className="footer"><span>© 2026 SoulNova Technologies</span><span><i className="live-dot"/> All systems operational</span><span>Made for better schools <span className="heart">♥</span></span></footer>
        </div>
      </main>
    </div>
  )
}