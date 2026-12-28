import {useCallback,useEffect,useState} from 'react'
import {RefreshCw,Save,Settings2,ShieldCheck} from 'lucide-react'
import {supabase} from '../lib/supabase'
type SchoolSettings={id:string;school_code:string;official_name:string;display_name:string;email:string;phone:string;website:string|null;timezone:string;academic_year:string|null;school_status:string}
export default function PlatformSettingsWorkspace(){
 const [schools,setSchools]=useState<SchoolSettings[]>([]),[schoolId,setSchoolId]=useState('')
 const [form,setForm]=useState({display_name:'',email:'',phone:'',website:'',timezone:'Asia/Kolkata',academic_year:''})
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data,error}=await supabase.from('schools').select('id,school_code,official_name,display_name,email,phone,website,timezone,academic_year,school_status').order('official_name')
  if(error){setError(error.message);setSchools([]);setLoading(false);return}
  const list=(data??[]) as SchoolSettings[];setSchools(list)
  const selected=list.find(s=>s.id===schoolId)??list[0]
  if(selected){setSchoolId(selected.id);setForm({display_name:selected.display_name,email:selected.email,phone:selected.phone,website:selected.website??'',timezone:selected.timezone,academic_year:selected.academic_year??''})}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 useEffect(()=>{const selected=schools.find(s=>s.id===schoolId);if(selected)setForm({display_name:selected.display_name,email:selected.email,phone:selected.phone,website:selected.website??'',timezone:selected.timezone,academic_year:selected.academic_year??''})},[schoolId,schools])
 async function save(){
  if(!supabase||!schoolId)return
  setSaving(true);setError('');setNotice('')
  const {data:auth}=await supabase.auth.getUser()
  if(!auth.user){setError('Your session has expired. Sign in again.');setSaving(false);return}
  const {error:updateError}=await supabase.from('schools').update({
   display_name:form.display_name.trim(),email:form.email.trim(),phone:form.phone.trim(),
   website:form.website.trim()||null,timezone:form.timezone.trim(),academic_year:form.academic_year.trim()||null,
   updated_at:new Date().toISOString(),
  }).eq('id',schoolId)
  if(updateError){setError(updateError.message);setSaving(false);return}
  const {error:auditError}=await supabase.from('audit_logs').insert({
   school_id:schoolId,actor_user_id:auth.user.id,action:'platform_school_settings_updated',
   entity_type:'school_settings',details:{fields:['display_name','email','phone','website','timezone','academic_year']},
  })
  if(auditError)setNotice('Settings saved, but the audit entry could not be written: '+auditError.message)
  else setNotice('School settings saved and audit logged.')
  setSaving(false);await load()
 }
 return <main className="admissions-shell">
  <header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • PLATFORM PREFERENCES</div><h1>Platform settings</h1><p>Manage school identity, contact details, academic year and timezone.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></header>
  {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
  <section className="panel admissions-panel"><div className="panel-heading"><div><h2><Settings2 size={17}/> School profile settings</h2><p>Changes are scoped to the selected school and recorded in the platform audit trail.</p></div><ShieldCheck size={20}/></div>
   <label className="wizard-field">School<select value={schoolId} onChange={e=>setSchoolId(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.display_name} · {s.school_code}</option>)}</select></label>
   {schools.find(s=>s.id===schoolId)&&<p className="directory-note">Legal name: {schools.find(s=>s.id===schoolId)?.official_name} · Status: {schools.find(s=>s.id===schoolId)?.school_status}</p>}
   <div className="admission-form">
    <label className="wizard-field">Display name<input required value={form.display_name} onChange={e=>setForm({...form,display_name:e.target.value})}/></label>
    <label className="wizard-field">Contact email<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
    <label className="wizard-field">Contact phone<input required type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
    <label className="wizard-field">Website<input type="url" value={form.website} onChange={e=>setForm({...form,website:e.target.value})} placeholder="https://"/></label>
    <label className="wizard-field">School timezone<input required value={form.timezone} onChange={e=>setForm({...form,timezone:e.target.value})} placeholder="Asia/Kolkata"/></label>
    <label className="wizard-field">Current academic year<input value={form.academic_year} onChange={e=>setForm({...form,academic_year:e.target.value})} placeholder="2026–2027"/></label>
   </div>
   <div className="admission-form-actions"><button className="primary-button" disabled={saving||loading||!schoolId||!form.display_name.trim()||!form.email.trim()||!form.phone.trim()||!form.timezone.trim()} onClick={()=>void save()}><Save size={15}/>{saving?'Saving…':'Save school settings'}</button></div>
   {loading&&<div className="empty-state">Loading school settings…</div>}
   {!loading&&schools.length===0&&<div className="empty-state">No school records are available to configure.</div>}
  </section>
  <footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Platform preferences</span><span>{schools.length} school records</span></footer>
 </main>
}
