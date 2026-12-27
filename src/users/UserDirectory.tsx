import { useEffect, useMemo, useState } from 'react'
import { Search, Users, RefreshCw, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Profile = { id: string; full_name: string; role: string; account_status: string; school_id: string | null; phone: string | null; created_at: string }
const roleLabels: Record<string, string> = { super_admin:'Super Admin', school_admin:'School Admin', principal:'Principal', accountant:'Accountant', hr_manager:'HR Manager', teacher:'Teacher', student:'Student', parent:'Parent', librarian:'Librarian', transport_manager:'Transport Manager' }

export default function UserDirectory() {
  const [profiles,setProfiles]=useState<Profile[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [query,setQuery]=useState('')
  const [role,setRole]=useState('all')
  const [status,setStatus]=useState('all')
  async function loadProfiles() {
    if(!supabase){setError('Supabase is not configured.');setLoading(false);return}
    setLoading(true);setError('')
    const {data,error:requestError}=await supabase.from('profiles').select('id, full_name, role, account_status, school_id, phone, created_at').order('created_at',{ascending:false}).limit(500)
    if(requestError){setError(requestError.message);setProfiles([])}else{setProfiles((data??[]) as Profile[])}
    setLoading(false)
  }
  useEffect(()=>{void loadProfiles()},[])
  const filtered=useMemo(()=>profiles.filter(profile=>{
    const term=query.trim().toLowerCase()
    const matches=!term||profile.full_name.toLowerCase().includes(term)||profile.id.toLowerCase().includes(term)||(profile.phone??'').toLowerCase().includes(term)
    return matches&&(role==='all'||profile.role===role)&&(status==='all'||profile.account_status===status)
  }),[profiles,query,role,status])
  const activeCount=profiles.filter(p=>p.account_status==='active').length
  const pendingCount=profiles.filter(p=>p.account_status==='invitation_pending').length
  return <section className="directory-page">
    <div className="directory-heading"><div><div className="eyebrow"><span className="live-dot"/> PLATFORM ACCESS</div><h1>Users &amp; Roles</h1><p>Review accounts and role assignments across SoulNova.</p></div><button className="secondary-button" onClick={()=>void loadProfiles()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="directory-metrics">
      <article className="metric-card"><div className="metric-top"><span>Total accounts</span><div className="metric-icon"><Users size={18}/></div></div><div className="metric-value">{profiles.length}</div><div className="metric-foot">Loaded account profiles</div></article>
      <article className="metric-card"><div className="metric-top"><span>Active accounts</span><div className="metric-icon"><ShieldCheck size={18}/></div></div><div className="metric-value">{activeCount}</div><div className="metric-foot">Currently active</div></article>
      <article className="metric-card"><div className="metric-top"><span>Invitations pending</span><div className="metric-icon"><Users size={18}/></div></div><div className="metric-value">{pendingCount}</div><div className="metric-foot">Awaiting activation</div></article>
    </div>
    <div className="panel directory-panel"><div className="panel-heading"><div><h2>Account directory</h2><p>Read-only data from the secured profiles table.</p></div></div>
      <div className="directory-toolbar"><label className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, phone or account ID"/></label>
        <select aria-label="Filter by role" value={role} onChange={e=>setRole(e.target.value)}><option value="all">All roles</option>{Object.entries(roleLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="invitation_pending">Invitation pending</option><option value="suspended">Suspended</option></select>
      </div>
      {error&&<div className="empty-state" role="alert">Could not load accounts: {error}</div>}
      {loading?<div className="empty-state">Loading secured account directory…</div>:<div className="table-scroll"><table><thead><tr><th>ACCOUNT</th><th>ROLE</th><th>SCHOOL SCOPE</th><th>STATUS</th><th>CREATED</th></tr></thead><tbody>
        {filtered.map(p=><tr key={p.id}><td><div className="school-cell"><div className="school-avatar blue">{p.full_name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</div><div><strong>{p.full_name}</strong><span>{p.phone||p.id.slice(0,8)}</span></div></div></td><td><span className="plan-pill">{roleLabels[p.role]??p.role}</span></td><td className="student-count">{p.school_id?p.school_id.slice(0,8):'Platform'}</td><td><span className={`status-pill ${p.account_status==='active'?'active':p.account_status==='suspended'?'suspended':'pending'}`}><i/>{p.account_status.replace('_',' ')}</span></td><td className="student-count">{new Date(p.created_at).toLocaleDateString('en-IN')}</td></tr>)}
      </tbody></table>{filtered.length===0&&!error&&<div className="empty-state">No accounts match these filters.</div>}</div>}
      <div className="table-bottom"><span>Showing <strong>{filtered.length}</strong> of <strong>{profiles.length}</strong> loaded accounts</span><span>Maximum 500 records per refresh</span></div>
    </div>
    <p className="directory-note">Read-only release. Account creation and role changes require trusted server-side workflows and audit logging.</p>
  </section>
}
