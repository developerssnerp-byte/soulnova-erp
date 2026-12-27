import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props={schoolId:string;fullName:string}
type Year={id:string;name:string;starts_on:string;ends_on:string;is_current:boolean}
type Teacher={id:string;full_name:string}
type Assignment={id:string;class_id:string;subject_id:string;teacher_id:string|null}
type Named={id:string;name:string;sort_order?:number;code?:string|null}
export default function AcademicWorkspace({schoolId,fullName}:Props){
 const [years,setYears]=useState<Year[]>([]),[classes,setClasses]=useState<Named[]>([]),[subjects,setSubjects]=useState<Named[]>([]),[teachers,setTeachers]=useState<Teacher[]>([]),[assignments,setAssignments]=useState<Assignment[]>([])
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [tab,setTab]=useState<'years'|'classes'|'subjects'|'assignments'>('years')
 const [yearForm,setYearForm]=useState({name:'',starts:'',ends:''}),[name,setName]=useState(''),[code,setCode]=useState(''),[assignmentForm,setAssignmentForm]=useState({classId:'',subjectId:'',teacherId:''})
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [y,c,s,a,t]=await Promise.all([
   supabase.from('academic_years').select('id,name,starts_on,ends_on,is_current').eq('school_id',schoolId).order('starts_on',{ascending:false}),
   supabase.from('classes').select('id,name,sort_order').eq('school_id',schoolId).order('sort_order').order('name'),
   supabase.from('subjects').select('id,name,code').eq('school_id',schoolId).order('name'),
   supabase.from('class_subjects').select('id,class_id,subject_id,teacher_id').eq('school_id',schoolId).order('created_at',{ascending:false}),
   supabase.from('profiles').select('id,full_name').eq('school_id',schoolId).eq('role','teacher').eq('account_status','active').order('full_name')
  ])
  const failed=[y,c,s,a,t].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{setYears((y.data??[]) as Year[]);setClasses((c.data??[]) as Named[]);setSubjects((s.data??[]) as Named[]);setAssignments((a.data??[]) as Assignment[]);setTeachers((t.data??[]) as Teacher[])}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('');setNotice('')
  let result
  if(tab==='years')result=await supabase.from('academic_years').insert({school_id:schoolId,name:yearForm.name.trim(),starts_on:yearForm.starts,ends_on:yearForm.ends})
  else if(tab==='classes')result=await supabase.from('classes').insert({school_id:schoolId,name:name.trim(),sort_order:classes.length+1})
  else if(tab==='subjects')result=await supabase.from('subjects').insert({school_id:schoolId,name:name.trim(),code:code.trim()||null})
  else result=await supabase.from('class_subjects').upsert({school_id:schoolId,class_id:assignmentForm.classId,subject_id:assignmentForm.subjectId,teacher_id:assignmentForm.teacherId||null},{onConflict:'class_id,subject_id'})
  setSaving(false)
  if(result?.error){setError(result.error.message);return}
  setName('');setCode('');setYearForm({name:'',starts:'',ends:''});setAssignmentForm({classId:'',subjectId:'',teacherId:''});setNotice('Saved successfully.');await load()
 }
 async function setCurrent(id:string){
  if(!supabase)return
  setError('');setNotice('')
  const {error:updateError}=await supabase.rpc('set_current_academic_year',{p_academic_year_id:id})
  if(updateError)setError(updateError.message)
  else{setNotice('Current academic year updated.');await load()}
 }
 const activeRows=tab==='years'?years:tab==='classes'?classes:tab==='subjects'?subjects:assignments
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Academic setup</h1><p>Welcome, {fullName}. Configure your school’s academic structure.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Academic catalogue</h2><p>School-scoped academic years, classes and subjects.</p></div></div>
 <div className="academic-tabs">{(['years','classes','subjects','assignments'] as const).map(t=><button key={t} className={tab===t?'academic-tab active':'academic-tab'} onClick={()=>setTab(t)}>{t==='years'?'Academic years':t==='classes'?'Classes':t==='subjects'?'Subjects':'Teaching assignments'}</button>)}</div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 <form className="academic-form" onSubmit={submit}>
 {tab==='assignments'?<><label className="wizard-field">Class<select required value={assignmentForm.classId} onChange={e=>setAssignmentForm({...assignmentForm,classId:e.target.value})}><option value="">Select class</option>{classes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="wizard-field">Subject<select required value={assignmentForm.subjectId} onChange={e=>setAssignmentForm({...assignmentForm,subjectId:e.target.value})}><option value="">Select subject</option>{subjects.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="wizard-field">Teacher<select value={assignmentForm.teacherId} onChange={e=>setAssignmentForm({...assignmentForm,teacherId:e.target.value})}><option value="">Unassigned</option>{teachers.map(x=><option key={x.id} value={x.id}>{x.full_name}</option>)}</select></label></>:tab==='years'?<><label className="wizard-field">Academic year name<input required placeholder="2026–2027" value={yearForm.name} onChange={e=>setYearForm({...yearForm,name:e.target.value})}/></label><label className="wizard-field">Starts on<input required type="date" value={yearForm.starts} onChange={e=>setYearForm({...yearForm,starts:e.target.value})}/></label><label className="wizard-field">Ends on<input required type="date" min={yearForm.starts||undefined} value={yearForm.ends} onChange={e=>setYearForm({...yearForm,ends:e.target.value})}/></label></>:<><label className="wizard-field">{tab==='classes'?'Class name':'Subject name'}<input required placeholder={tab==='classes'?'e.g. Grade 1':'e.g. Mathematics'} value={name} onChange={e=>setName(e.target.value)}/></label>{tab==='subjects'&&<label className="wizard-field">Subject code (optional)<input value={code} onChange={e=>setCode(e.target.value)} placeholder="MATH"/></label>}</>}
 <button className="primary-button academic-add" disabled={saving}><Plus size={15}/>{saving?'Saving…':tab==='assignments'?'Save assignment':'Add '+(tab==='years'?'academic year':tab==='classes'?'class':'subject')}</button>
 </form>
 <div className="table-scroll"><table><thead><tr>{tab==='years'?<><th>ACADEMIC YEAR</th><th>STARTS</th><th>ENDS</th><th>STATUS</th><th/></>:tab==='assignments'?<><th>CLASS</th><th>SUBJECT</th><th>TEACHER</th></>:<><th>NAME</th>{tab==='subjects'&&<th>CODE</th>}<th>RECORD</th></>}</tr></thead><tbody>{tab==='years'?years.map(y=><tr key={y.id}><td>{y.name}</td><td>{new Date(y.starts_on+'T00:00:00').toLocaleDateString('en-IN')}</td><td>{new Date(y.ends_on+'T00:00:00').toLocaleDateString('en-IN')}</td><td><span className="plan-pill">{y.is_current?'Current':'Upcoming / past'}</span></td><td>{!y.is_current&&<button className="text-button" onClick={()=>void setCurrent(y.id)}>Set current</button>}</td></tr>):tab==='assignments'?assignments.map(a=><tr key={a.id}><td>{classes.find(x=>x.id===a.class_id)?.name??'—'}</td><td>{subjects.find(x=>x.id===a.subject_id)?.name??'—'}</td><td>{teachers.find(x=>x.id===a.teacher_id)?.full_name??'Unassigned'}</td></tr>):activeRows.map(row=><tr key={row.id}><td>{(row as Named).name}</td>{tab==='subjects'&&<td>{(row as Named).code||'—'}</td>}<td><span className="plan-pill">Configured</span></td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading academic records…</div>:activeRows.length===0?<div className="empty-state">No {tab} configured yet. Add the first record above.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Academic administration</span></footer></main>
}
