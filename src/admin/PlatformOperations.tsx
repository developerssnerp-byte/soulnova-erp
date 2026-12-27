import {useCallback,useEffect,useMemo,useState} from 'react'
import {Activity,Layers3,RefreshCw,Search,ShieldCheck,ToggleLeft,ToggleRight} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {SOULNOVA_MODULES} from '../auth/access-control'
type Section='modules'|'audit'|'subscriptions'
type School={id:string;official_name:string;display_name:string|null;school_code:string|null;subscription_plan:string;subscription_status:string;school_status:string;student_limit:number;subscription_starts_on:string|null;subscription_ends_on:string|null}
type ModuleRow={school_id:string;module_key:string;enabled:boolean}
type Audit={id:string;school_id:string|null;actor_user_id:string|null;action:string;entity_type:string;entity_id:string|null;details:Record<string,unknown>;created_at:string}
const labels:Record<string,string>={dashboard:'Dashboard',school_management:'School management',user_management:'User management',roles_permissions:'Roles & permissions',student_management:'Student management',staff_management:'Staff management',academic_management:'Academic management',finance_management:'Finance management',hr_payroll:'HR & payroll',transport_management:'Transport management',library_management:'Library management',inventory_management:'Inventory management',communication:'Communication',reports_analytics:'Reports & analytics',security_audit:'Security & audit',system_settings:'System settings',integrations:'Integrations',backup_restore:'Backup & restore'}
export default function PlatformOperations({section}:{section:Section}){
 const [schools,setSchools]=useState<School[]>([]),[modules,setModules]=useState<ModuleRow[]>([]),[audit,setAudit]=useState<Audit[]>([])
 const [selectedSchool,setSelectedSchool]=useState(''),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[saving,setSaving]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [s,m,a]=await Promise.all([
   supabase.from('schools').select('id,official_name,display_name,school_code,subscription_plan,subscription_status,school_status,student_limit,subscription_starts_on,subscription_ends_on').order('official_name'),
   supabase.from('school_modules').select('school_id,module_key,enabled'),
   supabase.from('audit_logs').select('id,school_id,actor_user_id,action,entity_type,entity_id,details,created_at').order('created_at',{ascending:false}).limit(300)
  ])
  const failed=[s,m,a].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{const list=(s.data??[]) as School[];setSchools(list);setModules((m.data??[]) as ModuleRow[]);setAudit((a.data??[]) as Audit[]);setSelectedSchool(v=>v||list[0]?.id||'')}
  setLoading(false)
 },[])
 useEffect(()=>{void load()},[load])
 async function toggle(module:string,enabled:boolean){
  if(!supabase||!selectedSchool)return
  const key=selectedSchool+':'+module;setSaving(key);setError('');setNotice('')
  const {error:e}=await supabase.from('school_modules').upsert({school_id:selectedSchool,module_key:module,enabled},{onConflict:'school_id,module_key'})
  setSaving('')
  if(e){setError(e.message);return}
  setNotice('Module setting updated.');await load()
 }
 const schoolName=(id:string|null)=>id?schools.find(s=>s.id===id)?.display_name||schools.find(s=>s.id===id)?.official_name||id.slice(0,8):'Platform'
 const selected=schools.find(s=>s.id===selectedSchool)
 const filteredAudit=useMemo(()=>audit.filter(a=>`${a.action} ${a.entity_type} ${a.entity_id??''} ${a.school_id??''}`.toLowerCase().includes(query.toLowerCase())),[audit,query])
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • PLATFORM OPERATIONS</div><h1>{section==='modules'?'School modules':section==='audit'?'Security & audit':'Subscriptions'}</h1><p>Super Admin controls across registered schools.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></header>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 {section==='modules'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2><Layers3 size={17}/> Module access</h2><p>Enable or disable module availability for one school.</p></div></div><label className="wizard-field platform-school-select">School<select value={selectedSchool} onChange={e=>setSelectedSchool(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.display_name||s.official_name}</option>)}</select></label>{selected&&<div className="platform-school-context"><strong>{selected.display_name||selected.official_name}</strong><span>{selected.school_code||'No school code'} • {selected.school_status}</span></div>}<div className="module-grid">{SOULNOVA_MODULES.map(module=>{const row=modules.find(m=>m.school_id===selectedSchool&&m.module_key===module);const enabled=row?.enabled??true;const busy=saving===selectedSchool+':'+module;return <article className="module-toggle-card" key={module}><div><strong>{labels[module]??module}</strong><span>{row?'Custom setting':'Default enabled'}</span></div><button className={enabled?'module-switch enabled':'module-switch'} disabled={!selectedSchool||busy} aria-label={(enabled?'Disable ':'Enable ')+(labels[module]??module)} onClick={()=>void toggle(module,!enabled)}>{enabled?<ToggleRight size={23}/>:<ToggleLeft size={23}/>}<span>{busy?'Saving':enabled?'Enabled':'Disabled'}</span></button></article>})}</div>{loading&&<div className="empty-state">Loading school module settings…</div>}</section>}
 {section==='subscriptions'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2>Subscription register</h2><p>Current plan and subscription status from school records. Billing transactions are not yet connected.</p></div><strong>{schools.length} schools</strong></div><div className="table-scroll"><table><thead><tr><th>SCHOOL</th><th>PLAN</th><th>SUBSCRIPTION</th><th>SCHOOL STATUS</th><th>STUDENT LIMIT</th><th>STARTS</th><th>ENDS</th></tr></thead><tbody>{schools.map(s=><tr key={s.id}><td>{s.display_name||s.official_name}</td><td>{s.subscription_plan}</td><td>{s.subscription_status}</td><td>{s.school_status}</td><td>{s.student_limit}</td><td>{s.subscription_starts_on??'—'}</td><td>{s.subscription_ends_on??'—'}</td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading subscriptions…</div>}{!loading&&schools.length===0&&<div className="empty-state">No school subscription records.</div>}</div></section>}
 {section==='audit'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2><ShieldCheck size={17}/> Audit trail</h2><p>Latest 300 security and administrative events.</p></div><strong>{audit.length} events</strong></div><div className="table-toolbar"><label className="table-search"><Search size={16}/><input placeholder="Search action, entity or ID" value={query} onChange={e=>setQuery(e.target.value)}/></label></div><div className="table-scroll"><table><thead><tr><th>TIME</th><th>ACTION</th><th>ENTITY</th><th>SCHOOL</th><th>ACTOR</th><th>DETAILS</th></tr></thead><tbody>{filteredAudit.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleString('en-IN')}</td><td>{a.action}</td><td>{a.entity_type}{a.entity_id?' • '+a.entity_id.slice(0,8):''}</td><td>{schoolName(a.school_id)}</td><td>{a.actor_user_id?.slice(0,8)??'System'}</td><td><code>{JSON.stringify(a.details)}</code></td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading audit events…</div>}{!loading&&filteredAudit.length===0&&<div className="empty-state">No audit events match this search.</div>}</div></section>}
 <footer className="footer"><span>© 2026 SoulNova Technologies</span><span><Activity size={13}/> Platform operations</span></footer></main>
}
