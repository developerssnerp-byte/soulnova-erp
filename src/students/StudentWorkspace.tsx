import { useCallback,useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import { FileSpreadsheet,Plus,RefreshCw,Search } from 'lucide-react'
import GoogleSheetsStudentImport from './GoogleSheetsStudentImport'
import { supabase } from '../lib/supabase'
type Student={id:string;admission_number:string;first_name:string;last_name:string|null;guardian_name:string|null;guardian_phone:string|null;status:string;admission_date:string}
type Option={id:string;name:string}
export default function StudentWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}){
 const [rows,setRows]=useState<Student[]>([]),[years,setYears]=useState<Option[]>([]),[classes,setClasses]=useState<Option[]>([]),[sections,setSections]=useState<Option[]>([])
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[query,setQuery]=useState(''),[open,setOpen]=useState(false),[bulkImport,setBulkImport]=useState(false)
 const [form,setForm]=useState({first:'',last:'',dob:'',guardian:'',phone:'',admissionNo:'',year:'',classId:'',sectionId:'',roll:''})
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [s,y,c]=await Promise.all([
   supabase.from('students').select('id,admission_number,first_name,last_name,guardian_name,guardian_phone,status,admission_date').eq('school_id',schoolId).order('created_at',{ascending:false}).limit(500),
   supabase.from('academic_years').select('id,name').eq('school_id',schoolId).order('starts_on',{ascending:false}),
   supabase.from('classes').select('id,name').eq('school_id',schoolId).order('sort_order').order('name')
  ])
  const failed=[s,y,c].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{setRows((s.data??[]) as Student[]);setYears((y.data??[]) as Option[]);setClasses((c.data??[]) as Option[])}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 useEffect(()=>{
  if(!supabase||!form.classId){setSections([]);return}
  let active=true
  supabase.from('sections').select('id,name').eq('school_id',schoolId).eq('class_id',form.classId).order('name').then(({data,error:e})=>{if(!active)return;if(e)setError(e.message);else setSections((data??[]) as Option[])})
  return()=>{active=false}
 },[schoolId,form.classId])
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('')
  const {data:created,error:createError}=await supabase.from('students').insert({
   school_id:schoolId,admission_number:form.admissionNo.trim(),first_name:form.first.trim(),last_name:form.last.trim()||null,
   date_of_birth:form.dob||null,guardian_name:form.guardian.trim(),guardian_phone:form.phone.trim()
  }).select('id').single()
  if(createError||!created){setError(createError?.message||'Student could not be created.');setSaving(false);return}
  const {error:enrollError}=await supabase.from('student_enrollments').insert({
   school_id:schoolId,student_id:created.id,academic_year_id:form.year,class_id:form.classId,
   section_id:form.sectionId||null,roll_number:form.roll.trim()||null
  })
  setSaving(false)
  if(enrollError){setError('Student record was created, but enrollment failed: '+enrollError.message);await load();return}
  setForm({first:'',last:'',dob:'',guardian:'',phone:'',admissionNo:'',year:'',classId:'',sectionId:'',roll:''});setOpen(false);await load()
 }
 const filtered=rows.filter(s=>`${s.admission_number} ${s.first_name} ${s.last_name??''} ${s.guardian_name??''} ${s.guardian_phone??''}`.toLowerCase().includes(query.toLowerCase()))
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Student records</h1><p>Welcome, {fullName}. Manage student profiles and class enrollment.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Students</h2><p>{rows.length} records loaded from your school.</p></div><div className="admission-form-actions"><button className="secondary-button" onClick={()=>{setOpen(false);setBulkImport(v=>!v)}}><FileSpreadsheet size={15}/> Bulk import</button><button className="primary-button" onClick={()=>{setBulkImport(false);setOpen(v=>!v)}}><Plus size={15}/> Add student</button></div></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{bulkImport&&<GoogleSheetsStudentImport schoolId={schoolId} onComplete={()=>void load()} onClose={()=>setBulkImport(false)}/>}
 {open&&<form className="admission-form" onSubmit={submit}>
 <label className="wizard-field">Admission number<input required value={form.admissionNo} onChange={e=>setForm({...form,admissionNo:e.target.value})}/></label>
 <label className="wizard-field">First name<input required value={form.first} onChange={e=>setForm({...form,first:e.target.value})}/></label>
 <label className="wizard-field">Last name<input value={form.last} onChange={e=>setForm({...form,last:e.target.value})}/></label>
 <label className="wizard-field">Date of birth<input type="date" value={form.dob} onChange={e=>setForm({...form,dob:e.target.value})}/></label>
 <label className="wizard-field">Guardian name<input required value={form.guardian} onChange={e=>setForm({...form,guardian:e.target.value})}/></label>
 <label className="wizard-field">Guardian phone<input required type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
 <label className="wizard-field">Academic year<select required value={form.year} onChange={e=>setForm({...form,year:e.target.value})}><option value="">Select year</option>{years.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <label className="wizard-field">Class<select required value={form.classId} onChange={e=>setForm({...form,classId:e.target.value,sectionId:''})}><option value="">Select class</option>{classes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <label className="wizard-field">Section<select value={form.sectionId} onChange={e=>setForm({...form,sectionId:e.target.value})}><option value="">No section</option>{sections.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <label className="wizard-field">Roll number<input value={form.roll} onChange={e=>setForm({...form,roll:e.target.value})}/></label>
 <div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setOpen(false)}>Cancel</button><button className="primary-button" disabled={saving||!years.length||!classes.length}>{saving?'Saving…':'Create student & enroll'}</button></div>
 </form>}
 <div className="table-toolbar"><label className="table-search"><Search size={16}/><input placeholder="Search name, admission number or guardian" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 <div className="table-scroll"><table><thead><tr><th>ADMISSION NO.</th><th>STUDENT</th><th>GUARDIAN</th><th>ADMISSION DATE</th><th>STATUS</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td>{s.admission_number}</td><td>{s.first_name} {s.last_name??''}</td><td>{s.guardian_name??'—'}<br/>{s.guardian_phone??''}</td><td>{new Date(s.admission_date+'T00:00:00').toLocaleDateString('en-IN')}</td><td><span className="plan-pill">{s.status}</span></td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading students…</div>:filtered.length===0?<div className="empty-state">No students found. Add the first student record.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Student administration</span></footer></main>
}
