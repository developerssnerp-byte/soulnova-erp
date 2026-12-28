import {BookOpen,ShieldCheck,Users,School,MessageCircle,ClipboardList} from 'lucide-react'
export default function PlatformHelpWorkspace(){
 const items=[
  {icon:School,title:'School onboarding',text:'Create a school from the Overview page, complete its registration details, and review its status in Schools.'},
  {icon:Users,title:'Users and role access',text:'Use Users & Roles to invite accounts, review assigned roles and activate the nine school-role demo accounts. The Super Admin account remains separate.'},
  {icon:BookOpen,title:'Academic operations',text:'School Admin and Principal manage admissions, students, classes, sections, attendance, timetable, examinations and report cards. Teachers work only with their assigned classes and subjects.'},
  {icon:ClipboardList,title:'Operational workspaces',text:'Accountants manage school finance records; HR Managers manage staff, payroll and leave; Librarians manage circulation; Transport Managers manage routes and student assignments.'},
  {icon:MessageCircle,title:'Parent communication',text:'Parents use verified family links, published results, notices and teacher messaging. WhatsApp delivery additionally requires Meta approval, verified parent consent and server-side secrets.'},
  {icon:ShieldCheck,title:'Security and audit',text:'Role selection is a workspace shortcut, not an access grant. Server-side authorization and school-scoped RLS determine which records can be read or changed. Review platform activity in Security & Audit.'},
 ]
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • HELP CENTRE</div><h1>Help & support</h1><p>Quick guidance for platform administration and school operations.</p></div></header>
  <div className="directory-metrics">{items.map((item,i)=>{const Icon=item.icon;return <article className="panel admissions-panel" key={item.title}><div className="metric-icon"><Icon size={18}/></div><h2>{item.title}</h2><p>{item.text}</p></article>})}</div>
  <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Project documentation</h2><p>Integration and operational setup instructions.</p></div></div><ul><li><a href="https://github.com/developerssnerp-byte/soulnova-erp/tree/feature/admissions-workflow/docs" target="_blank" rel="noreferrer">SoulNova setup documentation</a></li><li><a href="https://github.com/developerssnerp-byte/soulnova-erp/blob/feature/admissions-workflow/docs/WHATSAPP_BUSINESS_SETUP.md" target="_blank" rel="noreferrer">Official WhatsApp Business setup</a></li><li><a href="https://github.com/developerssnerp-byte/soulnova-erp" target="_blank" rel="noreferrer">SoulNova source repository</a></li></ul><p className="directory-note">For a school login, role assignment or family-link issue, contact that school's administrator. For platform-wide access, use the configured Super Admin account.</p></section>
 </main>
}
