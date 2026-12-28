import {useCallback,useEffect,useState} from 'react'
import {RefreshCw,Search} from 'lucide-react'
import {supabase} from '../lib/supabase'
type Staff={id:string;full_name:string;role:string;account_status:string;created_at:string}
export default function StaffWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}){
 const [rows,setRows]=useState<Staff[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[query,setQuery]=useState(''),[role,setRole]=useState('all')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data,error:e}=await supabase.from('profiles').select('id,full_name,role,account_status,created_at').eq('school_id',schoolId).in('role',['school_admin','principal','accountant','hr_manager','teacher','librarian','transport_manager']).order('full_name').limit(1000)
  if(e)setError(e.message);else setRows((data??[]) as Staff[])
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 const filtered=rows.filter(s=>(role==='all'||s.role===role)&&`${s.full_name} ${s.role} ${s.account_status}`.toLowerCase().includes(query.toLowerCase()))
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • HUMAN RESOURCES</div><h1>Staff directory</h1><p>Welcome, {fullName}. View staff accounts assigned to your school.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2>School staff</h2><p>Directory is read-only. Account provisioning remains a trusted admin operation.</p></div><strong>{rows.length} profiles</strong></div>{error&&<div className="wizard-error" role="alert">{error}</div>}
 <div className="table-toolbar"><label className="table-search"><Search size={16}/><input placeholder="Search staff name or role" value={query} onChange={e=>setQuery(e.target.value)}/></label><select value={role} onChange={e=>setRole(e.target.value)}><option value="all">All roles</option><option value="teacher">Teachers</option><option value="principal">Principals</option><option value="accountant">Accountants</option><option value="hr_manager">HR managers</option><option value="librarian">Librarians</option><option value="transport_manager">Transport managers</option></select></div>
 <div className="table-scroll"><table><thead><tr><th>STAFF MEMBER</th><th>ROLE</th><th>ACCOUNT STATUS</th><th>JOINED</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td>{s.full_name}</td><td>{s.role.replace('_',' ')}</td><td><span className="plan-pill">{s.account_status.replace('_',' ')}</span></td><td>{new Date(s.created_at).toLocaleDateString('en-IN')}</td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading staff profiles…</div>:filtered.length===0?<div className="empty-state">No staff profiles match your search.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Human resources</span></footer></main>
}
