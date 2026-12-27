import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props={schoolId:string;fullName:string}
type Year={id:string;name:string;starts_on:string;ends_on:string;is_current:boolean}
type Named={id:string;name:string;sort_order?:number;code?:string|null}
export default function AcademicWorkspace({schoolId,fullName}:Props){
 const [years,setYears]=useState<Year[]>([]),[classes,setClasses]=useState<Named[]>([]),[subjects,setSubjects]=useState<Named[]>([])
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [tab,setTab]=useState<'years'|'classes'|'subjects'>('years')
 const [yearForm,setYearForm]=useState({name:'',starts:'',ends:''}),[name,setName]=useState(''),[code,setCode]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [y,c,s]=await Promise.all([
   supabase.from('academic_years').select('id,name,starts_on,ends_on,is_current').eq('school_id',schoolId).order('starts_on',{ascending:false}),
   supabase.from('classes').select('id,name,sort_order').eq('school_id',schoolId).order('sort_order').order('name'),
   supabase.from('subjects').select('id,name,code').eq('school_id',schoolId).order('name')
  ])
  const failed=[y,c,s].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{setYears((y.data??[]) as Year[]);setClasses((c.data??[]) as Named[]);setSubjects((s.data??[]) as Named[])}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('');setNotice('')
  let result
  if(tab==='years')result=await supabase.from('academic_years').insert({school_id:schoolId,name:yearForm.name.trim(),starts_on:yearForm.starts,ends_on:yearForm.ends})
  else if(tab==='classes')result=await supabase.from('classes').insert({school_id:schoolId,name:name.trim(),sort_order:classes.length+1})
  else result=await supabase.from('subjects').insert({school_id:schoolId,name:name.trim(),code:code.trim()||null})
  setSaving(false)
  if(result?.error){setError(result.error.message);return}
  setName('');setCode('');setYearForm({name:'',starts:'',ends:''});setNotice('Saved successfully.');await load()
 }
 async function setCurrent(id:string){
  if(!supabase)return
  setError('');setNotice('')
  const {error:updateError}=await supabase.from('academic_years').update({is_current:true}).eq('id',id).eq('school_id',schoolId)
  if(updateError)setError(updateError.message)
  else{setNotice('Current academic year updated.');await load()}
 }
 const activeRows=tab==='years'?years:tab==='classes'?classes:subjects
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Academic setup</h1><p>Welcome, {fullName}. Configure your school’s academic structure.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Academic catalogue</h2><p>School-scoped academic years, classes and subjects.</p></div></div>
 <div className="academic-tabs">{(['years','classes','subjects'] as const).map(t=><button key={t} className={tab===t?'academic-tab active':'academic-tab'} onClick={()=>setTab(t)}>{t==='years'?'Academic years':t==='classes'?'Classes':'Subjects'}</button>)}</div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 <form className="academic-form" onSubmit={submit}>
 {tab==='years'?<><label className="wizard-field">Academic year name<input required placeholder="2026–2027" value={yearForm.name} onChange={e=>setYearForm({...yearForm,name:e.target.value})}/></label><label className="wizard-field">Starts on<input required type="date" value={yearForm.starts} onChange={e=>setYearForm({...yearForm,starts:e.target.value})}/></label><label className="wizard-field">Ends on<input required type="date" min={yearForm.starts||undefined} value={yearForm.ends} onChange={e=>setYearForm({...yearForm,ends:e.target.value})}/></label></>:<><label className="wizard-field">{tab==='classes'?'Class name':'Subject name'}<input required placeholder={tab==='classes'?'e.g. Grade 1':'e.g. Mathematics'} value={name} onChange={e=>setName(e.target.value)}/></label>{tab==='subjects'&&<label className="wizard-field">Subject code (optional)<input value={code} onChange={e=>setCode(e.target.value)} placeholder="MATH"/></label>}</>}
 <button className="primary-button academic-add" disabled={saving}><Plus size={15}/>{saving?'Saving…':'Add '+(tab==='years'?'academic year':tab==='classes'?'class':'subject')}</button>
 </form>
 <div className="table-scroll"><table><thead><tr>{tab==='years'?<><th>ACADEMIC YEAR</th><th>STARTS</th><th>ENDS</th><th>STATUS</th><th/></>:<><th>NAME</th>{tab==='subjects'&&<th>CODE</th>}<th>RECORD</th></>}</tr></thead><tbody>{tab==='years'?years.map(y=><tr key={y.id}><td>{y.name}</td><td>{new Date(y.starts_on+'T00:00:00').toLocaleDateString('en-IN')}</td><td>{new Date(y.ends_on+'T00:00:00').toLocaleDateString('en-IN')}</td><td><span className="plan-pill">{y.is_current?'Current':'Upcoming / past'}</span></td><td>{!y.is_current&&<button className="text-button" onClick={()=>void setCurrent(y.id)}>Set current</button>}</td></tr>):activeRows.map(row=><tr key={row.id}><td>{row.name}</td>{tab==='subjects'&&<td>{(row as Named).code||'—'}</td>}<td><span className="plan-pill">Configured</span></td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading academic records…</div>:activeRows.length===0?<div className="empty-state">No {tab} configured yet. Add the first record above.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Academic administration</span></footer></main>
}
