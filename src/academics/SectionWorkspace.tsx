import {useCallback,useEffect,useState} from 'react'
import type {FormEvent} from 'react'
import {Plus,RefreshCw} from 'lucide-react'
import {supabase} from '../lib/supabase'
type Item={id:string;name:string;class_id:string;capacity:number|null;room:string|null}
type Option={id:string;name:string}
export default function SectionWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}){
 const [rows,setRows]=useState<Item[]>([]),[classes,setClasses]=useState<Option[]>([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false)
 const [form,setForm]=useState({name:'',classId:'',capacity:'',room:''})
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [s,c]=await Promise.all([
   supabase.from('sections').select('id,name,class_id,capacity,room').eq('school_id',schoolId).order('name'),
   supabase.from('classes').select('id,name').eq('school_id',schoolId).order('name')
  ])
  const failed=[s,c].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{setRows((s.data??[]) as Item[]);setClasses((c.data??[]) as Option[])}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('')
  const {error:e2}=await supabase.from('sections').insert({school_id:schoolId,class_id:form.classId,name:form.name.trim(),capacity:form.capacity?Number(form.capacity):null,room:form.room.trim()||null})
  setSaving(false)
  if(e2){setError(e2.message);return}
  setForm({name:'',classId:'',capacity:'',room:''});setOpen(false);await load()
 }
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Class sections</h1><p>Welcome, {fullName}. Configure sections, rooms and capacities.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Sections</h2><p>Sections are linked to a class within this school.</p></div><button className="primary-button" onClick={()=>setOpen(v=>!v)}><Plus size={15}/> Add section</button></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}
 {open&&<form className="admission-form" onSubmit={submit}><label className="wizard-field">Class<select required value={form.classId} onChange={e=>setForm({...form,classId:e.target.value})}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="wizard-field">Section name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="A"/></label><label className="wizard-field">Capacity<input type="number" min="1" value={form.capacity} onChange={e=>setForm({...form,capacity:e.target.value})}/></label><label className="wizard-field">Room<input value={form.room} onChange={e=>setForm({...form,room:e.target.value})}/></label><div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setOpen(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?'Saving…':'Save section'}</button></div></form>}
 <div className="table-scroll"><table><thead><tr><th>SECTION</th><th>CLASS</th><th>ROOM</th><th>CAPACITY</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td>{classes.find(c=>c.id===r.class_id)?.name??'—'}</td><td>{r.room??'—'}</td><td>{r.capacity??'Not set'}</td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading sections…</div>:rows.length===0?<div className="empty-state">No sections configured yet.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Academic administration</span></footer></main>
}
