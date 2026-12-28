import { useEffect, useState } from 'react'
import { Building2, Users, GraduationCap, RefreshCw, LogOut, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { SoulNovaRole } from '../auth/access-control'

type Props={schoolId:string;fullName:string;role:SoulNovaRole;onSignOut:()=>void}
type School={official_name:string;display_name:string|null;city:string|null;state:string|null;school_status:string;academic_year:string|null}
const roleLabel:Record<string,string>={school_admin:'School Admin',principal:'Principal'}
export default function SchoolWorkspace({schoolId,fullName,role,onSignOut}:Props){
 const [school,setSchool]=useState<School|null>(null)
 const [staff,setStaff]=useState<number|null>(null)
 const [students,setStudents]=useState<number|null>(null)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 async function refresh(){
  if(!supabase){setError('Supabase is not configured.');setLoading(false);return}
  setLoading(true);setError('')
  const [schoolResult,staffResult,studentResult]=await Promise.all([
   supabase.from('schools').select('official_name, display_name, city, state, school_status, academic_year').eq('id',schoolId).maybeSingle(),
   supabase.from('profiles').select('id',{count:'exact',head:true}).eq('school_id',schoolId).eq('account_status','active').in('role',['teacher','principal','school_admin','accountant','hr_manager','librarian','transport_manager']),
   supabase.from('profiles').select('id',{count:'exact',head:true}).eq('school_id',schoolId).eq('account_status','active').eq('role','student')
  ])
  const failed=[schoolResult,staffResult,studentResult].find(x=>x.error)
  if(failed?.error){setError(failed.error.message);setSchool(null);setStaff(null);setStudents(null)}
  else{setSchool(schoolResult.data as School|null);setStaff(staffResult.count??0);setStudents(studentResult.count??0)}
  setLoading(false)
 }
 useEffect(()=>{void refresh()},[schoolId])
 return <main className="school-workspace"><header className="school-workspace-top"><div className="brand"><div className="brand-mark">SN</div><div><div className="brand-name">SoulNova</div><div className="brand-caption">SCHOOL WORKSPACE</div></div></div><button className="secondary-button" onClick={onSignOut}><LogOut size={15}/> Sign out</button></header>
 <section className="school-workspace-content"><div className="eyebrow"><span className="live-dot"/> VERIFIED SCHOOL ACCESS</div><h1>Welcome, {fullName}</h1><p className="workspace-subtitle">You are signed in as {roleLabel[role]}. Your data access is restricted to your assigned school.</p>
 {error&&<div className="empty-state" role="alert">Unable to load school overview: {error}</div>}
 <article className="panel school-identity"><div className="school-identity-icon"><Building2 size={22}/></div><div><h2>{school?.display_name||school?.official_name||'Your school'}</h2><p>{[school?.city,school?.state].filter(Boolean).join(', ')||'School location not set'}</p></div><span className="plan-pill">{school?.school_status||'Loading'}</span></article>
 <div className="directory-metrics"><article className="metric-card"><div className="metric-top"><span>Active staff</span><div className="metric-icon"><Users size={18}/></div></div><div className="metric-value">{loading?'—':staff??'—'}</div><div className="metric-foot">Profiles assigned to this school</div></article><article className="metric-card"><div className="metric-top"><span>Active student accounts</span><div className="metric-icon"><GraduationCap size={18}/></div></div><div className="metric-value">{loading?'—':students??'—'}</div><div className="metric-foot">Student portal profiles</div></article><article className="metric-card"><div className="metric-top"><span>Academic year</span><div className="metric-icon"><ShieldCheck size={18}/></div></div><div className="metric-value" style={{fontSize:18}}>{school?.academic_year||'—'}</div><div className="metric-foot">Configured school year</div></article></div>
 <section className="panel school-module-panel"><div className="panel-heading"><div><h2>School modules</h2><p>Module screens are enabled after their data workflows and role policies pass validation.</p></div><button className="secondary-button" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div><div className="empty-state">Your school workspace is connected. Student admissions, attendance, timetable, examinations, fees and staff workflows are being delivered in staged releases.</div></section>
 </section></main>
}
