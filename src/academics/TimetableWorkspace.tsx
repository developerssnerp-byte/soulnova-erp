import {useCallback,useEffect,useState} from 'react'
import type {FormEvent} from 'react'
import {Plus,RefreshCw} from 'lucide-react'
import {supabase} from '../lib/supabase'
type Option={id:string;name:string}
type Subject={id:string;class_id:string;subject_id:string;subjects?:{name:string}|null}
type Entry={id:string;academic_year_id:string;class_id:string;section_id:string|null;class_subject_id:string;day_of_week:number;starts_at:string;ends_at:string;room:string|null}
const days=['','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
export default function TimetableWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}){
 const [years,setYears]=useState<Option[]>([]),[classes,setClasses]=useState<Option[]>([]),[sections,setSections]=useState<Option[]>([]),[subjects,setSubjects]=useState<Subject[]>([]),[entries,setEntries]=useState<Entry[]>([]),[allSections,setAllSections]=useState<Option[]>([]),[allClassSubjects,setAllClassSubjects]=useState<Subject[]>([])
 const [form,setForm]=useState({year:'',classId:'',sectionId:'',subjectId:'',day:'1',start:'09:00',end:'09:45',room:''})
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[open,setOpen]=useState(false)
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [y,c,t,allS,allCS]=await Promise.all([
   supabase.from('academic_years').select('id,name').eq('school_id',schoolId).order('starts_on',{ascending:false}),
   supabase.from('classes').select('id,name').eq('school_id',schoolId).order('name'),
   supabase.from('timetable_entries').select('id,academic_year_id,class_id,section_id,class_subject_id,day_of_week,starts_at,ends_at,room').eq('school_id',schoolId).order('day_of_week').order('starts_at'),
   supabase.from('sections').select('id,name,class_id').eq('school_id',schoolId),
   supabase.from('class_subjects').select('id,class_id,subject_id,subjects(name)').eq('school_id',schoolId)
  ])
  const failed=[y,c,t,allS,allCS].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{setYears((y.data??[]) as Option[]);setClasses((c.data??[]) as Option[]);setEntries((t.data??[]) as Entry[]);setAllSections((allS.data??[]) as Option[]);setAllClassSubjects((allCS.data??[]) as unknown as Subject[])}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 useEffect(()=>{
  if(!supabase||!form.classId){setSections([]);setSubjects([]);return}
  let active=true
  Promise.all([
   supabase.from('sections').select('id,name').eq('school_id',schoolId).eq('class_id',form.classId).order('name'),
   supabase.from('class_subjects').select('id,class_id,subject_id,subjects(name)').eq('school_id',schoolId).eq('class_id',form.classId)
  ]).then(([s,cs])=>{if(!active)return;if(s.error)setError(s.error.message);else setSections((s.data??[]) as Option[]);if(cs.error)setError(cs.error.message);else setSubjects((cs.data??[]) as unknown as Subject[])})
  return()=>{active=false}
 },[schoolId,form.classId])
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('');setNotice('')
  const {data:auth}=await supabase.auth.getUser()
  const {error:e2}=await supabase.from('timetable_entries').insert({school_id:schoolId,academic_year_id:form.year,class_id:form.classId,section_id:form.sectionId||null,class_subject_id:form.subjectId,day_of_week:Number(form.day),starts_at:form.start,ends_at:form.end,room:form.room.trim()||null,created_by:auth.user?.id??null})
  setSaving(false);if(e2){setError(e2.message);return}
  setForm(v=>({...v,subjectId:'',room:''}));setOpen(false);setNotice('Timetable slot created.');await load()
 }
 const getClass=(id:string)=>classes.find(x=>x.id===id)?.name??'—'
 const getSection=(id:string|null)=>allSections.find(x=>x.id===id)?.name??(id?'Section':'All sections')
 const getSubject=(id:string)=>allClassSubjects.find(x=>x.id===id)?.subjects?.name??'Subject'
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Timetable</h1><p>Welcome, {fullName}. Schedule class and subject periods.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Class timetable</h2><p>Only subjects configured for the selected class can be scheduled.</p></div><button className="primary-button" onClick={()=>setOpen(v=>!v)}><Plus size={15}/> Add period</button></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 {open&&<form className="admission-form" onSubmit={submit}><label className="wizard-field">Academic year<select required value={form.year} onChange={e=>setForm({...form,year:e.target.value})}><option value="">Select year</option>{years.map(y=><option key={y.id} value={y.id}>{y.name}</option>)}</select></label><label className="wizard-field">Class<select required value={form.classId} onChange={e=>setForm({...form,classId:e.target.value,sectionId:'',subjectId:''})}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="wizard-field">Section<select value={form.sectionId} onChange={e=>setForm({...form,sectionId:e.target.value})}><option value="">All sections</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="wizard-field">Class subject<select required value={form.subjectId} onChange={e=>setForm({...form,subjectId:e.target.value})}><option value="">Select subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.subjects?.name??'Subject'}</option>)}</select></label><label className="wizard-field">Day<select value={form.day} onChange={e=>setForm({...form,day:e.target.value})}>{days.slice(1).map((d,i)=><option key={d} value={i+1}>{d}</option>)}</select></label><label className="wizard-field">Starts<input required type="time" value={form.start} onChange={e=>setForm({...form,start:e.target.value})}/></label><label className="wizard-field">Ends<input required type="time" value={form.end} onChange={e=>setForm({...form,end:e.target.value})}/></label><label className="wizard-field">Room<input value={form.room} onChange={e=>setForm({...form,room:e.target.value})}/></label><div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setOpen(false)}>Cancel</button><button className="primary-button" disabled={saving||!years.length||!classes.length||!subjects.length}>{saving?'Saving…':'Save period'}</button></div></form>}
 <div className="table-scroll"><table><thead><tr><th>DAY</th><th>TIME</th><th>CLASS</th><th>SECTION</th><th>SUBJECT</th><th>ROOM</th></tr></thead><tbody>{entries.map(e=><tr key={e.id}><td>{days[e.day_of_week]}</td><td>{e.starts_at.slice(0,5)}–{e.ends_at.slice(0,5)}</td><td>{getClass(e.class_id)}</td><td>{getSection(e.section_id)}</td><td>{getSubject(e.class_subject_id)}</td><td>{e.room??'—'}</td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading timetable…</div>:entries.length===0?<div className="empty-state">No periods scheduled yet.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Academic administration</span></footer></main>
}
