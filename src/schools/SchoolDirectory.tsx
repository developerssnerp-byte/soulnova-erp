import { useEffect, useMemo, useState } from 'react'
import { Search, School, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'

type SchoolRow = { id:string; school_code:string|null; official_name:string; display_name:string|null; city:string|null; state:string|null; subscription_plan:string; subscription_status:string; school_status:string; created_at:string }
export default function SchoolDirectory(){
 const [rows,setRows]=useState<SchoolRow[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [query,setQuery]=useState('')
 const [status,setStatus]=useState('all')
 const [savingSchool,setSavingSchool]=useState('')
 const [notice,setNotice]=useState('')
 async function load(){
  if(!supabase){setError('Supabase is not configured.');setLoading(false);return}
  setLoading(true);setError('')
  const {data,error:requestError}=await supabase.from('schools').select('id, school_code, official_name, display_name, city, state, subscription_plan, subscription_status, school_status, created_at').order('created_at',{ascending:false}).limit(500)
  if(requestError){setError(requestError.message);setRows([])}else{setRows((data??[]) as SchoolRow[])}
  setLoading(false)
 }
 useEffect(()=>{void load()},[])
 const filtered=useMemo(()=>rows.filter(s=>{
  const term=query.trim().toLowerCase()
  const match=!term||s.official_name.toLowerCase().includes(term)||(s.display_name??'').toLowerCase().includes(term)||(s.school_code??'').toLowerCase().includes(term)||(s.city??'').toLowerCase().includes(term)||(s.state??'').toLowerCase().includes(term)
  return match&&(status==='all'||s.school_status===status)
 }),[rows,query,status])
 async function reviewSchool(id:string,nextStatus:string){
  if(!supabase)return
  setSavingSchool(id);setError('');setNotice('')
  const {data,error:invokeError}=await supabase.functions.invoke('review-school',{body:{school_id:id,school_status:nextStatus}})
  if(invokeError||data?.error){setError(invokeError?.message||data?.error||'School review failed.');setSavingSchool('');return}
  setNotice('School status updated and audit event recorded.')
  await load()
  setSavingSchool('')
 }
 const active=rows.filter(s=>s.school_status==='Active').length
 const pending=rows.filter(s=>s.school_status==='Pending Verification').length
 return <section className="directory-page">
  <div className="directory-heading"><div><div className="eyebrow"><span className="live-dot"/> PLATFORM MANAGEMENT</div><h1>Schools</h1><p>School records registered across the SoulNova platform.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
  {notice&&<div className="academic-notice" role="status">{notice}</div>}
  <div className="directory-metrics">
   <article className="metric-card"><div className="metric-top"><span>Total schools</span><div className="metric-icon"><School size={18}/></div></div><div className="metric-value">{rows.length}</div><div className="metric-foot">Loaded school records</div></article>
   <article className="metric-card"><div className="metric-top"><span>Active schools</span><div className="metric-icon"><School size={18}/></div></div><div className="metric-value">{active}</div><div className="metric-foot">Currently active</div></article>
   <article className="metric-card"><div className="metric-top"><span>Pending verification</span><div className="metric-icon"><School size={18}/></div></div><div className="metric-value">{pending}</div><div className="metric-foot">Awaiting review</div></article>
  </div>
  <div className="panel directory-panel"><div className="panel-heading"><div><h2>School directory</h2><p>Live school data; actions will be added with audited approval workflows.</p></div></div>
   <div className="directory-toolbar"><label className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search school, code or location"/></label><select aria-label="Filter school status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="Active">Active</option>{s.school_status==='Pending Verification'&&<option value="Pending Verification" disabled>Pending verification</option>}<option value="Suspended">Suspended</option></select></div>
   {error&&<div className="empty-state" role="alert">Could not load schools: {error}</div>}
   {loading?<div className="empty-state">Loading school records…</div>:<div className="table-scroll"><table><thead><tr><th>SCHOOL</th><th>SCHOOL CODE</th><th>PLAN</th><th>SUBSCRIPTION</th><th>STATUS</th><th>REGISTERED</th><th>REVIEW ACTION</th></tr></thead><tbody>
    {filtered.map(s=><tr key={s.id}><td><div className="school-cell"><div className="school-avatar blue">{(s.display_name||s.official_name).split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</div><div><strong>{s.display_name||s.official_name}</strong><span>{[s.city,s.state].filter(Boolean).join(', ')||s.official_name}</span></div></div></td><td className="student-count">{s.school_code||'—'}</td><td><span className="plan-pill">{s.subscription_plan||'Unassigned'}</span></td><td className="student-count">{s.subscription_status||'—'}</td><td><span className={`status-pill ${s.school_status==='Active'?'active':s.school_status==='Suspended'?'suspended':'pending'}`}><i/>{s.school_status}</span></td><td className="student-count">{new Date(s.created_at).toLocaleDateString('en-IN')}</td><td>{s.school_status==='Pending Verification'?<select aria-label={'Review '+(s.display_name||s.official_name)} value={s.school_status} disabled={savingSchool===s.id} onChange={e=>void reviewSchool(s.id,e.target.value)}><option value="Pending Verification" disabled>Pending verification</option><option value="Active">Activate school</option></select>:<span className="student-count">Further status controls pending security rollout</span>}</td></tr>)}
   </tbody></table>{filtered.length===0&&!error&&<div className="empty-state">No schools match these filters.</div>}</div>}
   <div className="table-bottom"><span>Showing <strong>{filtered.length}</strong> of <strong>{rows.length}</strong> loaded schools</span><span>Maximum 500 records per refresh</span></div>
  </div>
 </section>
}
