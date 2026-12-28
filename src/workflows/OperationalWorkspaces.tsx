/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { RefreshCw, Plus, Check, X, Send, FileText, BusFront, CalendarDays, MessageCircle } from 'lucide-react'

type Props = { schoolId: string; fullName: string }

export function TransportAssignmentsWorkspace({ schoolId, fullName }: Props) {
  const [roster,setRoster]=useState<any[]>([])
  const [routes,setRoutes]=useState<any[]>([])
  const [vehicles,setVehicles]=useState<any[]>([])
  const [rows,setRows]=useState<any[]>([])
  const [form,setForm]=useState({student:'',route:'',vehicle:'',pickup:'',dropoff:'',starts:new Date().toISOString().slice(0,10)})
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true);setError('')
    const [s,r,v,a]=await Promise.all([
      supabase.from('transport_student_roster').select('student_id,admission_number,first_name,last_name,academic_year_id,class_name,section_name,roll_number').order('first_name'),
      supabase.from('transport_routes').select('id,route_code,route_name,is_active').eq('school_id',schoolId).eq('is_active',true).order('route_name'),
      supabase.from('transport_vehicles').select('id,route_id,registration_number,capacity,status').eq('school_id',schoolId).eq('status','active').order('registration_number'),
      supabase.from('transport_student_assignments').select('id,student_id,route_id,vehicle_id,pickup_point,dropoff_point,starts_on,is_active').eq('school_id',schoolId).order('created_at',{ascending:false}).limit(1000)
    ])
    const failed=[s,r,v,a].find(x=>x.error)
    if(failed?.error)setError(failed.error.message)
    else{setRoster(s.data??[]);setRoutes(r.data??[]);setVehicles(v.data??[]);setRows(a.data??[])}
    setLoading(false)
  },[schoolId])
  useEffect(()=>{void load()},[load])
  async function deactivate(id:string){if(!supabase)return;const {error:e}=await supabase.from('transport_student_assignments').update({is_active:false}).eq('id',id);if(e)setError(e.message);else{setNotice('Transport assignment deactivated.');await load()}}
  async function submit(e:FormEvent){
    e.preventDefault();if(!supabase)return
    const student=roster.find(x=>x.student_id===form.student)
    if(!student){setError('Select an enrolled student.');return}
    if(rows.some(a=>a.student_id===student.student_id&&a.is_active)){
      setError('This student already has an active transport assignment. Deactivate it before assigning another route.')
      return
    }
    if(!routes.some(route=>route.id===form.route&&route.is_active)){
      setError('Choose an active route from this school.')
      return
    }
    if(form.vehicle){
      const vehicle=vehicles.find(v=>v.id===form.vehicle)
      if(!vehicle||vehicle.status!=='active'){setError('Choose an active vehicle.');return}
      const occupied=rows.filter(a=>a.vehicle_id===vehicle.id&&a.is_active).length
      if(occupied>=vehicle.capacity){
        setError('This vehicle has reached its capacity of '+vehicle.capacity+' students.')
        return
      }
    }
    const {data:auth}=await supabase.auth.getUser()
    if(!auth.user){setError('Your session has expired.');return}
    setSaving(true);setError('');setNotice('')
    const {error:e2}=await supabase.from('transport_student_assignments').insert({
      school_id:schoolId,student_id:student.student_id,academic_year_id:student.academic_year_id,
      route_id:form.route,vehicle_id:form.vehicle||null,pickup_point:form.pickup.trim(),
      dropoff_point:form.dropoff.trim()||null,starts_on:form.starts,created_by:auth.user.id
    })
    setSaving(false)
    if(e2){setError(e2.message);return}
    setNotice('Student assigned to transport route.')
    setForm({student:'',route:'',vehicle:'',pickup:'',dropoff:'',starts:new Date().toISOString().slice(0,10)})
    await load()
  }
  const studentName=(id:string)=>{const s=roster.find(x=>x.student_id===id);return s? s.first_name+' '+(s.last_name??'')+' • '+s.admission_number:id.slice(0,8)}
  const routeName=(id:string)=>routes.find(x=>x.id===id)?.route_name??'Route'
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • TRANSPORT</div><h1>Student route assignments</h1><p>Welcome, {fullName}. Assign enrolled students to approved routes and vehicles.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
    <section className="panel admissions-panel"><div className="panel-heading"><div><h2><BusFront size={17}/> Assign student</h2><p>Only the current academic-year roster is available here.</p></div></div>
      <form className="admission-form" onSubmit={submit}>
        <label className="wizard-field">Student<select required value={form.student} onChange={e=>setForm({...form,student:e.target.value})}><option value="">Select student</option>{roster.map(s=><option key={s.student_id} value={s.student_id}>{s.first_name} {s.last_name??''} · {s.admission_number} · {s.class_name}</option>)}</select></label>
        <label className="wizard-field">Route<select required value={form.route} onChange={e=>setForm({...form,route:e.target.value,vehicle:''})}><option value="">Select route</option>{routes.map(r=><option key={r.id} value={r.id}>{r.route_code} · {r.route_name}</option>)}</select></label>
        <label className="wizard-field">Vehicle<select value={form.vehicle} onChange={e=>setForm({...form,vehicle:e.target.value})}><option value="">No vehicle selected</option>{vehicles.filter(v=>!v.route_id||v.route_id===form.route).map(v=>{const occupied=rows.filter(a=>a.vehicle_id===v.id&&a.is_active).length;return <option key={v.id} value={v.id} disabled={occupied>=v.capacity}>{v.registration_number} · {Math.max(0,v.capacity-occupied)} seats left</option>})}</select></label>
        <label className="wizard-field">Pickup point<input required value={form.pickup} onChange={e=>setForm({...form,pickup:e.target.value})}/></label>
        <label className="wizard-field">Drop-off point<input value={form.dropoff} onChange={e=>setForm({...form,dropoff:e.target.value})}/></label>
        <label className="wizard-field">Start date<input type="date" required value={form.starts} onChange={e=>setForm({...form,starts:e.target.value})}/></label>
        <div className="admission-form-actions"><button className="primary-button" disabled={saving||!roster.length||!routes.length}>{saving?'Saving…':'Save assignment'}</button></div>
      </form>
    </section>
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Current assignments</h2><p>{rows.filter(x=>x.is_active).length} active assignments</p></div></div><div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>ROUTE</th><th>VEHICLE</th><th>PICKUP</th><th>START</th><th>STATUS</th><th/></tr></thead><tbody>{rows.map(a=><tr key={a.id}><td>{studentName(a.student_id)}</td><td>{routeName(a.route_id)}</td><td>{vehicles.find(v=>v.id===a.vehicle_id)?.registration_number??'—'}</td><td>{a.pickup_point}</td><td>{a.starts_on}</td><td>{a.is_active?'Active':'Inactive'}</td><td>{a.is_active?<button className="secondary-button" onClick={()=>void deactivate(a.id)}>Deactivate</button>:null}</td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading assignments…</div>}{!loading&&!rows.length&&<div className="empty-state">No route assignments yet.</div>}</div></section>
  </main>
}

export function LeaveManagementWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}) {
  const [rows,setRows]=useState<any[]>([]),[profiles,setProfiles]=useState<any[]>([])
  const [form,setForm]=useState({type:'Casual leave',start:'',end:'',reason:''})
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true);setError('')
    const [l,p]=await Promise.all([
      supabase.from('staff_leave_requests').select('id,profile_id,leave_type,starts_on,ends_on,reason,status,review_note,reviewed_by,created_at').eq('school_id',schoolId).order('created_at',{ascending:false}).limit(1000),
      supabase.from('profiles').select('id,full_name,role').eq('school_id',schoolId).order('full_name')
    ])
    const failed=[l,p].find(x=>x.error);if(failed?.error)setError(failed.error.message)
    else{setRows(l.data??[]);setProfiles(p.data??[])}
    setLoading(false)
  },[schoolId])
  useEffect(()=>{void load()},[load])
  async function submit(e:FormEvent){
    e.preventDefault();if(!supabase)return
    const {data:auth}=await supabase.auth.getUser();if(!auth.user){setError('Session expired.');return}
    if(!form.start||!form.end||form.end<form.start){setError('Choose a valid leave date range.');return}
    setSaving(true);setError('');setNotice('')
    const {data:overlap,error:overlapError}=await supabase.from('staff_leave_requests').select('id').eq('school_id',schoolId).eq('profile_id',auth.user.id).in('status',['pending','approved']).lte('starts_on',form.end).gte('ends_on',form.start).limit(1)
    if(overlapError){setSaving(false);setError(overlapError.message);return}
    if(overlap?.length){setSaving(false);setError('You already have a pending or approved leave request that overlaps these dates.');return}
    const {error:e2}=await supabase.from('staff_leave_requests').insert({school_id:schoolId,profile_id:auth.user.id,leave_type:form.type,starts_on:form.start,ends_on:form.end,reason:form.reason.trim()||null})
    setSaving(false);if(e2){setError(e2.message);return}
    setNotice('Leave request submitted.');setForm({type:'Casual leave',start:'',end:'',reason:''});await load()
  }
  async function review(id:string,status:'approved'|'rejected'){
    if(!supabase)return
    const {data:auth}=await supabase.auth.getUser();if(!auth.user){setError('Session expired.');return}
    setError('');const {error:e}=await supabase.from('staff_leave_requests').update({status,reviewed_by:auth.user.id,reviewed_at:new Date().toISOString()}).eq('id',id)
    if(e)setError(e.message);else{setNotice('Leave request '+status+'.');await load()}
  }
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • HUMAN RESOURCES</div><h1>Leave management</h1><p>Welcome, {fullName}. Submit, review and track staff leave requests.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
    <section className="panel admissions-panel"><div className="panel-heading"><div><h2><CalendarDays size={17}/> Request leave</h2><p>Staff members submit leave from their own signed-in accounts.</p></div></div><form className="admission-form" onSubmit={submit}>
      <label className="wizard-field">Leave type<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option>Casual leave</option><option>Sick leave</option><option>Earned leave</option><option>Unpaid leave</option><option>Other</option></select></label>
      <label className="wizard-field">From<input type="date" required value={form.start} onChange={e=>setForm({...form,start:e.target.value})}/></label>
      <label className="wizard-field">To<input type="date" required min={form.start||undefined} value={form.end} onChange={e=>setForm({...form,end:e.target.value})}/></label>
      <label className="wizard-field">Reason<textarea value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></label>
      <div className="admission-form-actions"><button className="primary-button" disabled={saving}>{saving?'Submitting…':'Submit request'}</button></div>
    </form></section>
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Leave register</h2><p>{rows.length} requests</p></div></div><div className="table-scroll"><table><thead><tr><th>STAFF</th><th>TYPE</th><th>DATES</th><th>REASON</th><th>STATUS</th><th>REVIEW</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{profiles.find(p=>p.id===r.profile_id)?.full_name??'Staff'}</td><td>{r.leave_type}</td><td>{r.starts_on} – {r.ends_on}</td><td>{r.reason??'—'}</td><td>{r.status}</td><td>{r.status==='pending'&&<span className="admissions-actions"><button className="secondary-button" onClick={()=>void review(r.id,'approved')}><Check size={14}/> Approve</button><button className="secondary-button" onClick={()=>void review(r.id,'rejected')}><X size={14}/> Reject</button></span>}</td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading leave requests…</div>}{!loading&&!rows.length&&<div className="empty-state">No leave requests yet.</div>}</div></section>
  </main>
}

export function HomeworkWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}) {
  const [assignments,setAssignments]=useState<any[]>([]),[homework,setHomework]=useState<any[]>([]),[submissions,setSubmissions]=useState<any[]>([])
  const [year,setYear]=useState(''),[form,setForm]=useState({classSubject:'',title:'',instructions:'',due:''})
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true);setError('')
    const {data:auth}=await supabase.auth.getUser()
    if(!auth.user){setError('Session expired.');setLoading(false);return}
    const [a,y,h,s]=await Promise.all([
      supabase.from('class_subjects').select('id,class_id,classes(name),subjects(name)').eq('school_id',schoolId).eq('teacher_id',auth.user.id),
      supabase.from('academic_years').select('id').eq('school_id',schoolId).eq('is_current',true).maybeSingle(),
      supabase.from('homework_assignments').select('id,class_subject_id,title,instructions,due_on,status,created_at').eq('school_id',schoolId).order('due_on',{ascending:false}),
      supabase.from('homework_submissions').select('id,homework_id,student_id,status,marks_obtained,feedback,submitted_at').eq('school_id',schoolId).order('submitted_at',{ascending:false}).limit(1000)
    ])
    const failed=[a,y,h,s].find(x=>x.error);if(failed?.error)setError(failed.error.message)
    else{setAssignments(a.data??[]);setYear(y.data?.id??'');setHomework(h.data??[]);setSubmissions(s.data??[])}
    setLoading(false)
  },[schoolId])
  useEffect(()=>{void load()},[load])
  async function create(e:FormEvent){
    e.preventDefault();if(!supabase)return
    const {data:auth}=await supabase.auth.getUser();if(!auth.user||!year){setError('An active academic year and signed-in teacher are required.');return}
    setSaving(true);setError('');setNotice('')
    const {error:e2}=await supabase.from('homework_assignments').insert({school_id:schoolId,academic_year_id:year,class_subject_id:form.classSubject,title:form.title.trim(),instructions:form.instructions.trim(),due_on:form.due,status:'published',created_by:auth.user.id})
    setSaving(false);if(e2){setError(e2.message);return}
    setNotice('Homework published to the assigned class.');setForm({classSubject:'',title:'',instructions:'',due:''});await load()
  }
  async function grade(id:string){
    if(!supabase)return
    const marks=window.prompt('Enter marks obtained (numbers only)');if(marks===null)return
    const normalized=marks.trim()
    const numericMarks=Number(normalized)
    if(!normalized||!Number.isFinite(numericMarks)||numericMarks<0){setError('Enter a valid non-negative mark.');return}
    const feedback=window.prompt('Feedback (optional)')??''
    const {data:auth}=await supabase.auth.getUser();if(!auth.user)return
    const {error:e}=await supabase.from('homework_submissions').update({marks_obtained:numericMarks,feedback:feedback.trim()||null,status:'graded',graded_by:auth.user.id,graded_at:new Date().toISOString()}).eq('id',id)
    if(e)setError(e.message);else{setNotice('Submission graded.');await load()}
  }
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • TEACHER WORKSPACE</div><h1>Homework & assignments</h1><p>Welcome, {fullName}. Publish tasks to your assigned classes and review submissions.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
    <section className="panel admissions-panel"><div className="panel-heading"><div><h2><FileText size={17}/> Publish homework</h2><p>Only your assigned class subjects are selectable.</p></div></div><form className="admission-form" onSubmit={create}>
      <label className="wizard-field">Class and subject<select required value={form.classSubject} onChange={e=>setForm({...form,classSubject:e.target.value})}><option value="">Select assignment</option>{assignments.map(a=><option key={a.id} value={a.id}>{a.classes?.name??'Class'} · {a.subjects?.name??'Subject'}</option>)}</select></label>
      <label className="wizard-field">Title<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label className="wizard-field">Instructions<textarea value={form.instructions} onChange={e=>setForm({...form,instructions:e.target.value})}/></label>
      <label className="wizard-field">Due date<input type="date" required min={new Date().toISOString().slice(0,10)} value={form.due} onChange={e=>setForm({...form,due:e.target.value})}/></label>
      <div className="admission-form-actions"><button className="primary-button" disabled={saving||!assignments.length||!year}>{saving?'Publishing…':'Publish homework'}</button></div>
    </form></section>
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Published homework</h2><p>{homework.length} assignments</p></div></div><div className="table-scroll"><table><thead><tr><th>TITLE</th><th>CLASS / SUBJECT</th><th>DUE</th><th>STATUS</th><th>SUBMISSIONS</th></tr></thead><tbody>{homework.map(h=><tr key={h.id}><td>{h.title}</td><td>{assignments.find(a=>a.id===h.class_subject_id)?.classes?.name??'Class'} · {assignments.find(a=>a.id===h.class_subject_id)?.subjects?.name??'Subject'}</td><td>{h.due_on}</td><td>{h.status}</td><td>{submissions.filter(s=>s.homework_id===h.id).length}</td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading homework…</div>}{!loading&&!homework.length&&<div className="empty-state">No homework published yet.</div>}</div></section>
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Student submissions</h2><p>Grade submissions from your assigned subjects.</p></div></div><div className="table-scroll"><table><thead><tr><th>HOMEWORK</th><th>STUDENT ID</th><th>SUBMITTED</th><th>STATUS</th><th>MARKS</th><th/></tr></thead><tbody>{submissions.map(s=><tr key={s.id}><td>{homework.find(h=>h.id===s.homework_id)?.title??'Homework'}</td><td>{s.student_id.slice(0,8)}</td><td>{s.submitted_at?new Date(s.submitted_at).toLocaleDateString('en-IN'):'—'}</td><td>{s.status}</td><td>{s.marks_obtained??'—'}</td><td>{s.status==='submitted'||s.status==='late'?<button className="secondary-button" onClick={()=>void grade(s.id)}>Grade</button>:null}</td></tr>)}</tbody></table>{!loading&&!submissions.length&&<div className="empty-state">No submissions yet.</div>}</div></section>
  </main>
}

export function ReportCardWorkspace({fullName}:{fullName:string}) {
  const [rows,setRows]=useState<any[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
  const load=useCallback(async()=>{if(!supabase)return;setLoading(true);setError('');const {data,error:e}=await supabase.from('published_student_report_cards').select('student_id,admission_number,first_name,last_name,exam_id,exam_name,academic_year_id,subject_count,marks_obtained,maximum_marks,percentage,subjects_passed,result').order('exam_name');if(e)setError(e.message);else setRows(data??[]);setLoading(false)},[])
  useEffect(()=>{void load()},[load])
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • ACADEMIC REPORTS</div><h1>Detailed report cards</h1><p>Welcome, {fullName}. Published exam summaries and subject performance.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}
    <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Published report cards</h2><p>Only published exams are included.</p></div></div><div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>EXAM</th><th>SUBJECTS</th><th>MARKS</th><th>PERCENTAGE</th><th>RESULT</th></tr></thead><tbody>{rows.map(r=><tr key={r.student_id+':'+r.exam_id}><td>{r.first_name} {r.last_name??''}</td><td>{r.admission_number}</td><td>{r.exam_name}</td><td>{r.subjects_passed}/{r.subject_count} passed</td><td>{r.marks_obtained}/{r.maximum_marks}</td><td>{r.percentage}%</td><td>{r.result}</td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading report cards…</div>}{!loading&&!rows.length&&<div className="empty-state">No published report cards are available.</div>}</div></section>
  </main>
}

export function ParentTeacherMessagingWorkspace({schoolId,fullName,role}:{schoolId:string;fullName:string;role:'parent'|'teacher'}) {
  const [conversations,setConversations]=useState<any[]>([]),[directory,setDirectory]=useState<any[]>([]),[messages,setMessages]=useState<any[]>([])
  const [selected,setSelected]=useState(''),[newTarget,setNewTarget]=useState(''),[body,setBody]=useState('')
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[sending,setSending]=useState(false)
  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true);setError('')
    const [c,d]=await Promise.all([
      supabase.from('parent_teacher_conversations').select('id,student_id,parent_profile_id,teacher_profile_id,class_subject_id,subject,status,created_at').eq('school_id',schoolId).order('created_at',{ascending:false}),
      role==='parent'?supabase.from('parent_teacher_directory').select('student_id,teacher_profile_id,teacher_name,class_subject_id,subject_name').eq('school_id',schoolId):Promise.resolve({data:[],error:null})
    ])
    const failed=[c,d].find(x=>x.error);if(failed?.error)setError(failed.error.message)
    else{setConversations(c.data??[]);setDirectory(d.data??[]);if(!selected&&c.data?.length)setSelected(c.data[0].id)}
    setLoading(false)
  },[schoolId,role,selected])
  useEffect(()=>{void load()},[load])
  useEffect(()=>{
    if(!supabase||!selected){setMessages([]);return}
    let active=true
    supabase.from('parent_teacher_messages').select('id,sender_profile_id,body,created_at').eq('school_id',schoolId).eq('conversation_id',selected).order('created_at').then(({data,error:e})=>{if(!active)return;if(e)setError(e.message);else setMessages(data??[])})
    return ()=>{active=false}
  },[schoolId,selected])
  async function startConversation(){
    if(!supabase||!newTarget)return
    const [studentId,classSubjectId]=newTarget.split(':')
    const target=directory.find(x=>x.student_id===studentId&&x.class_subject_id===classSubjectId);if(!target)return
    const {data:auth}=await supabase.auth.getUser();if(!auth.user)return
    const {data,error:e}=await supabase.from('parent_teacher_conversations').insert({
      school_id:schoolId,student_id:target.student_id,parent_profile_id:auth.user.id,
      teacher_profile_id:target.teacher_profile_id,class_subject_id:target.class_subject_id,
      subject:target.subject_name,created_by:auth.user.id
    }).select('id').single()
    if(e){setError(e.message);return}
    const created={id:data.id,student_id:target.student_id,parent_profile_id:auth.user.id,teacher_profile_id:target.teacher_profile_id,class_subject_id:target.class_subject_id,subject:target.subject_name,status:'open',created_at:new Date().toISOString()}
    setConversations(previous=>[created,...previous]);setSelected(data.id);setMessages([]);setNewTarget('')
  }
  async function send(e:FormEvent){
    e.preventDefault();if(!supabase||!selected||!body.trim())return
    const {data:auth}=await supabase.auth.getUser();if(!auth.user)return
    setSending(true);setError('')
    const {error:e2}=await supabase.from('parent_teacher_messages').insert({school_id:schoolId,conversation_id:selected,sender_profile_id:auth.user.id,body:body.trim()})
    setSending(false);if(e2){setError(e2.message);return}
    setBody('')
    const {data}=await supabase.from('parent_teacher_messages').select('id,sender_profile_id,body,created_at').eq('school_id',schoolId).eq('conversation_id',selected).order('created_at')
    setMessages(data??[])
  }
  const active=conversations.find(c=>c.id===selected)
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL COMMUNICATION</div><h1>Parent–teacher messages</h1><p>Welcome, {fullName}. Communicate inside verified school relationships.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}
    {role==='parent'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2><MessageCircle size={17}/> Start a conversation</h2><p>Only teachers assigned to your linked child's current class are listed.</p></div></div><div className="table-toolbar"><select value={newTarget} onChange={e=>setNewTarget(e.target.value)}><option value="">Select teacher and subject</option>{directory.map(d=><option key={d.class_subject_id+':'+d.student_id} value={d.student_id+':'+d.class_subject_id}>{d.teacher_name} · {d.subject_name} · Student {d.student_id.slice(0,8)}</option>)}</select><button className="primary-button" disabled={!newTarget} onClick={()=>void startConversation()}><Plus size={15}/> Start</button></div></section>}
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Conversations</h2><p>{conversations.length} conversations</p></div></div><div className="academic-tabs">{conversations.map(c=><button key={c.id} className={selected===c.id?'academic-tab active':'academic-tab'} onClick={()=>setSelected(c.id)}>{c.subject} · {c.student_id.slice(0,6)}</button>)}</div>{active?<><div className="portal-attendance-list">{messages.map(m=><div key={m.id}><span>{new Date(m.created_at).toLocaleString('en-IN')}</span><strong>{m.sender_profile_id===active.parent_profile_id?'Parent':'Teacher'}: {m.body}</strong></div>)}{!messages.length&&<p>No messages yet. Send the first message below.</p>}</div><form className="admission-form" onSubmit={send}><label className="wizard-field">Message<textarea required maxLength={10000} value={body} onChange={e=>setBody(e.target.value)}/></label><div className="admission-form-actions"><button className="primary-button" disabled={sending||!body.trim()}><Send size={15}/>{sending?' Sending…':' Send message'}</button></div></form></>:<div className="empty-state">{loading?'Loading conversations…':'No conversations yet.'}</div>}</section>
  </main>
}

export function SubscriptionBillingWorkspace({fullName}:{fullName:string}) {
  const [schools,setSchools]=useState<any[]>([]),[invoices,setInvoices]=useState<any[]>([]),[transactions,setTransactions]=useState<any[]>([])
  const [form,setForm]=useState({school:'',number:'',plan:'Standard',start:'',end:'',due:'',subtotal:'',tax:'0'})
  const [payment,setPayment]=useState({invoice:'',amount:'',reference:''})
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(async()=>{if(!supabase)return;setLoading(true);setError('');const [s,i,t]=await Promise.all([
    supabase.from('schools').select('id,official_name,subscription_plan,subscription_status').order('official_name'),
    supabase.from('platform_subscription_invoices').select('id,school_id,invoice_number,plan_name,period_start,period_end,due_on,total_amount,status,currency').order('created_at',{ascending:false}),
    supabase.from('platform_subscription_transactions').select('id,school_id,invoice_id,amount,currency,provider,provider_reference,status,received_at').order('received_at',{ascending:false})
  ]);const failed=[s,i,t].find(x=>x.error);if(failed?.error)setError(failed.error.message);else{setSchools(s.data??[]);setInvoices(i.data??[]);setTransactions(t.data??[]);setForm(v=>({...v,school:v.school||s.data?.[0]?.id||''}))}setLoading(false)},[])
  useEffect(()=>{void load()},[load])
  async function createInvoice(e:FormEvent){e.preventDefault();if(!supabase)return;const {data:auth}=await supabase.auth.getUser();if(!auth.user)return;setSaving(true);setError('');const {error:e2}=await supabase.from('platform_subscription_invoices').insert({school_id:form.school,invoice_number:form.number.trim(),plan_name:form.plan,period_start:form.start,period_end:form.end,due_on:form.due,subtotal:Number(form.subtotal),tax_amount:Number(form.tax),status:'issued',created_by:auth.user.id});setSaving(false);if(e2){setError(e2.message);return}setNotice('Subscription invoice issued.');setForm(v=>({...v,number:'',subtotal:'',tax:'0'}));await load()}
  async function recordPayment(e:FormEvent){e.preventDefault();if(!supabase)return;const inv=invoices.find(i=>i.id===payment.invoice);if(!inv)return;const {data:auth}=await supabase.auth.getUser();if(!auth.user)return;setSaving(true);setError('');const {error:e2}=await supabase.from('platform_subscription_transactions').insert({school_id:inv.school_id,invoice_id:inv.id,amount:Number(payment.amount),provider:'manual',provider_reference:payment.reference.trim()||null,status:'succeeded',recorded_by:auth.user.id});if(e2){setError(e2.message);setSaving(false);return}const paidBefore=transactions.filter(t=>t.invoice_id===inv.id&&t.status==='succeeded').reduce((n,t)=>n+Number(t.amount),0);const remaining=Math.max(0,Number(inv.total_amount)-paidBefore);if(Number(payment.amount)>remaining){setSaving(false);setError('Payment exceeds the remaining invoice balance of ₹'+remaining.toLocaleString('en-IN'));return}const paid=paidBefore+Number(payment.amount);const next=paid>=Number(inv.total_amount)?'paid':'partially_paid';const {error:e3}=await supabase.from('platform_subscription_invoices').update({status:next}).eq('id',inv.id);if(e3){setSaving(false);setError('Payment recorded but invoice status could not be updated: '+e3.message);return}const {error:schoolError}=await supabase.from('schools').update({subscription_plan:inv.plan_name,subscription_status:next==='paid'?'Active':'Payment Due',subscription_starts_on:inv.period_start,subscription_ends_on:inv.period_end}).eq('id',inv.school_id);setSaving(false);if(schoolError)setError('Payment recorded, but school subscription status did not update: '+schoolError.message);else setNotice('Manual payment recorded.');setPayment({invoice:'',amount:'',reference:''});await load()}
  const schoolName=(id:string)=>schools.find(s=>s.id===id)?.official_name??'School'
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • PLATFORM BILLING</div><h1>Subscription billing</h1><p>Welcome, {fullName}. Issue subscription invoices and record verified payments.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
    <section className="panel admissions-panel"><div className="panel-heading"><div><h2><FileText size={17}/> Create subscription invoice</h2><p>Creates a billing record; it does not charge a payment method.</p></div></div><form className="admission-form" onSubmit={createInvoice}>
      <label className="wizard-field">School<select required value={form.school} onChange={e=>setForm({...form,school:e.target.value})}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.official_name}</option>)}</select></label>
      <label className="wizard-field">Invoice number<input required value={form.number} onChange={e=>setForm({...form,number:e.target.value})}/></label>
      <label className="wizard-field">Plan<input required value={form.plan} onChange={e=>setForm({...form,plan:e.target.value})}/></label>
      <label className="wizard-field">Period start<input type="date" required value={form.start} onChange={e=>setForm({...form,start:e.target.value})}/></label>
      <label className="wizard-field">Period end<input type="date" required min={form.start||undefined} value={form.end} onChange={e=>setForm({...form,end:e.target.value})}/></label>
      <label className="wizard-field">Due date<input type="date" required value={form.due} onChange={e=>setForm({...form,due:e.target.value})}/></label>
      <label className="wizard-field">Subtotal (₹)<input type="number" min="0" step="0.01" required value={form.subtotal} onChange={e=>setForm({...form,subtotal:e.target.value})}/></label>
      <label className="wizard-field">Tax (₹)<input type="number" min="0" step="0.01" value={form.tax} onChange={e=>setForm({...form,tax:e.target.value})}/></label>
      <div className="admission-form-actions"><button className="primary-button" disabled={saving||!schools.length}>{saving?'Saving…':'Issue invoice'}</button></div>
    </form></section>
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Record manual payment</h2><p>Use only after confirming receipt outside SoulNova.</p></div></div><form className="admission-form" onSubmit={recordPayment}>
      <label className="wizard-field">Invoice<select required value={payment.invoice} onChange={e=>setPayment({...payment,invoice:e.target.value})}><option value="">Select invoice</option>{invoices.filter(i=>i.status!=='paid'&&i.status!=='void').map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {schoolName(i.school_id)} · ₹{i.total_amount}</option>)}</select></label>
      <label className="wizard-field">Amount received (₹)<input type="number" min="0.01" step="0.01" required value={payment.amount} onChange={e=>setPayment({...payment,amount:e.target.value})}/></label>
      <label className="wizard-field">Receipt / bank reference<input value={payment.reference} onChange={e=>setPayment({...payment,reference:e.target.value})}/></label>
      <div className="admission-form-actions"><button className="primary-button" disabled={saving||!payment.invoice}>{saving?'Saving…':'Record payment'}</button></div>
    </form></section>
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Invoices and transactions</h2><p>{invoices.length} invoices · {transactions.length} payment records</p></div></div><div className="table-scroll"><table><thead><tr><th>SCHOOL</th><th>INVOICE</th><th>PERIOD</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{invoices.map(i=><tr key={i.id}><td>{schoolName(i.school_id)}</td><td>{i.invoice_number}</td><td>{i.period_start} – {i.period_end}</td><td>₹{Number(i.total_amount).toLocaleString('en-IN')}</td><td>{i.status}</td></tr>)}</tbody></table>{loading&&<div className="empty-state">Loading billing records…</div>}{!loading&&!invoices.length&&<div className="empty-state">No subscription invoices yet.</div>}</div></section>
  </main>
}

type PlatformSection='overview'|'academics'|'finance'|'hr'|'transport'|'library'|'communication'|'reports'
const announcementAudiences = [
  ['school_admin','School Admin'],['principal','Principal'],['accountant','Accountant'],
  ['hr_manager','HR Manager'],['teacher','Teacher'],['student','Student'],
  ['parent','Parent'],['librarian','Librarian'],['transport_manager','Transport Manager'],
] as const

export function PlatformDepartmentWorkspace({section,fullName}:{section:PlatformSection;fullName:string}) {
  const [rows,setRows]=useState<any[]>([])
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [selectedSchool,setSelectedSchool]=useState('')
  const [announcements,setAnnouncements]=useState<any[]>([])
  const [parentConversations,setParentConversations]=useState<any[]>([])
  const [leaveRequests,setLeaveRequests]=useState<any[]>([])
  const [payrollRuns,setPayrollRuns]=useState<any[]>([])
  const [transportAssignments,setTransportAssignments]=useState<any[]>([])
  const [libraryLoans,setLibraryLoans]=useState<any[]>([])
  const [feeInvoices,setFeeInvoices]=useState<any[]>([])
  const [reportCards,setReportCards]=useState<any[]>([])
  const [reviewNote,setReviewNote]=useState('')
  const [saving,setSaving]=useState(false)
  const [form,setForm]=useState({title:'',body:'',audience:announcementAudiences.map(([role])=>role),status:'draft' as 'draft'|'published'})
  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true);setError('')
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{section}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else {
      const nextRows=data?.schools??[]
      setRows(nextRows)
      setSelectedSchool(current=>nextRows.some((school:any)=>school.school_id===current)?current:(nextRows[0]?.school_id??''))
    }
    setLoading(false)
  },[section])
  useEffect(()=>{void load()},[load])
  const loadReportCards=useCallback(async()=>{
    if(!supabase||section!=='academics'||!selectedSchool){setReportCards([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_published_report_cards',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setReportCards(data?.report_cards??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadReportCards()},[loadReportCards])
  const loadFeeLedger=useCallback(async()=>{
    if(!supabase||section!=='finance'||!selectedSchool){setFeeInvoices([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_school_fee_ledger',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setFeeInvoices(data?.invoices??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadFeeLedger()},[loadFeeLedger])
  const loadLibraryLoans=useCallback(async()=>{
    if(!supabase||section!=='library'||!selectedSchool){setLibraryLoans([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_library_loans',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setLibraryLoans(data?.loans??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadLibraryLoans()},[loadLibraryLoans])
  async function returnPlatformLibraryLoan(loanId:string){
    if(!supabase||!selectedSchool)return
    setSaving(true);setError('');setNotice('')
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{
      action:'return_library_loan',school_id:selectedSchool,loan_id:loanId,
    }})
    setSaving(false)
    if(e){setError(e.message);return}
    if(data?.error){setError(data.error);return}
    setNotice('Library book return recorded for '+selectedName+'.')
    await loadLibraryLoans()
    await load()
  }
  const loadTransportAssignments=useCallback(async()=>{
    if(!supabase||section!=='transport'||!selectedSchool){setTransportAssignments([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_transport_assignments',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setTransportAssignments(data?.assignments??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadTransportAssignments()},[loadTransportAssignments])
  async function deactivatePlatformAssignment(assignmentId:string){
    if(!supabase||!selectedSchool)return
    setSaving(true);setError('');setNotice('')
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{
      action:'deactivate_transport_assignment',school_id:selectedSchool,assignment_id:assignmentId,
    }})
    setSaving(false)
    if(e){setError(e.message);return}
    if(data?.error){setError(data.error);return}
    setNotice('Transport assignment deactivated for '+selectedName+'.')
    await loadTransportAssignments()
    await load()
  }
  const loadPayrollRuns=useCallback(async()=>{
    if(!supabase||section!=='hr'||!selectedSchool){setPayrollRuns([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_school_payroll',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setPayrollRuns(data?.payroll_runs??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadPayrollRuns()},[loadPayrollRuns])
  const loadLeaveRequests=useCallback(async()=>{
    if(!supabase||section!=='hr'||!selectedSchool){setLeaveRequests([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_leave_requests',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setLeaveRequests(data?.requests??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadLeaveRequests()},[loadLeaveRequests])
  async function reviewLeaveRequest(requestId:string,status:'approved'|'rejected'){
    if(!supabase||!selectedSchool)return
    setSaving(true);setError('');setNotice('')
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{
      action:'review_leave_request',school_id:selectedSchool,request_id:requestId,status,review_note:reviewNote,
    }})
    setSaving(false)
    if(e){setError(e.message);return}
    if(data?.error){setError(data.error);return}
    setNotice('Leave request '+status+' for '+selectedName+'.')
    setReviewNote('')
    await loadLeaveRequests()
    await load()
  }
  const loadAnnouncements=useCallback(async()=>{
    if(!supabase||section!=='communication'||!selectedSchool){setAnnouncements([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_announcements',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setAnnouncements(data?.announcements??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadAnnouncements()},[loadAnnouncements])
  const loadParentConversations=useCallback(async()=>{
    if(!supabase||section!=='communication'||!selectedSchool){setParentConversations([]);return}
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{action:'list_parent_teacher_conversations',school_id:selectedSchool}})
    if(e)setError(e.message)
    else if(data?.error)setError(data.error)
    else setParentConversations(data?.conversations??[])
  },[section,selectedSchool])
  useEffect(()=>{void loadParentConversations()},[loadParentConversations])
  async function saveAnnouncement(event:FormEvent){
    event.preventDefault()
    if(!supabase||!selectedSchool)return
    setSaving(true);setError('');setNotice('')
    const {data,error:e}=await supabase.functions.invoke('platform-admin',{body:{
      action:'create_announcement',school_id:selectedSchool,title:form.title,body:form.body,
      audience:form.audience,status:form.status,
    }})
    setSaving(false)
    if(e){setError(e.message);return}
    if(data?.error){setError(data.error);return}
    setNotice(form.status==='published'?'Announcement published to the selected school.':'Announcement saved as a draft.')
    setForm({title:'',body:'',audience:announcementAudiences.map(([role])=>role),status:'draft'})
    await loadAnnouncements()
    await load()
  }
  const metricKeys=Object.keys(rows[0]?.metrics??{})
  const titles:Record<PlatformSection,string>={overview:'Platform overview',academics:'Academic operations',finance:'Finance operations',hr:'HR & payroll operations',transport:'Transport operations',library:'Library operations',communication:'Communication operations',reports:'Platform reports'}
  const labels:Record<string,string>={students:'Students',profiles:'Staff profiles',attendance_records:'Attendance records',exams:'Exams',fee_invoices:'Fee invoices',transport_student_assignments:'Transport assignments',library_books:'Library books',staff_leave_requests:'Leave requests',homework_assignments:'Homework',parent_teacher_conversations:'Parent conversations',classes:'Classes',subjects:'Subjects',exam_marks:'Exam marks',fee_payments:'Fee payments',staff_salary_profiles:'Salary profiles',payroll_runs:'Payroll runs',transport_routes:'Routes',transport_vehicles:'Vehicles',school_announcements:'Announcements',parent_teacher_messages:'Messages'}
  const selectedName=rows.find(row=>row.school_id===selectedSchool)?.school_name??'Selected school'
  return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SUPER ADMIN</div><h1>{titles[section]}</h1><p>Welcome, {fullName}. Cross-school operations with server-side Super Admin authorization and audit logging.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
    {section==='academics'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2>Published student report cards</h2><p>View exam outcomes by school. Only report cards from published exams are included.</p></div></div>
      <label className="wizard-field">School<select required value={selectedSchool} onChange={event=>setSelectedSchool(event.target.value)}><option value="">Select school</option>{rows.map(row=><option key={row.school_id} value={row.school_id}>{row.school_name} · {row.school_code??row.school_status}</option>)}</select></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Academic results · {selectedName}</h2><p>{reportCards.length} published student report cards (maximum 250).</p></div><button className="secondary-button" onClick={()=>void loadReportCards()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh results</button></div>
      <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>EXAM</th><th>SUBJECTS PASSED</th><th>MARKS</th><th>PERCENTAGE</th><th>RESULT</th></tr></thead><tbody>{reportCards.map(item=><tr key={item.student_id+':'+item.exam_id}><td><strong>{item.first_name} {item.last_name??''}</strong></td><td>{item.admission_number}</td><td>{item.exam_name}</td><td>{item.subjects_passed}/{item.subject_count}</td><td>{item.marks_obtained}/{item.maximum_marks}</td><td>{item.percentage}%</td><td>{item.result}</td></tr>)}</tbody></table>{!loading&&!reportCards.length&&<div className="empty-state">No published report cards for this school yet.</div>}</div>
    </section>}
    {section==='finance'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2>School fee ledger</h2><p>Read-only cross-school fee invoice and receipt visibility. School accountants retain responsibility for recording and correcting payments. Platform subscription billing remains postponed.</p></div></div>
      <label className="wizard-field">School<select required value={selectedSchool} onChange={event=>setSelectedSchool(event.target.value)}><option value="">Select school</option>{rows.map(row=><option key={row.school_id} value={row.school_id}>{row.school_name} · {row.school_code??row.school_status}</option>)}</select></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Invoices · {selectedName}</h2><p>{feeInvoices.length} latest invoices (maximum 100).</p></div><button className="secondary-button" onClick={()=>void loadFeeLedger()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh ledger</button></div>
      <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>INVOICE</th><th>DUE DATE</th><th>AMOUNT</th><th>RECEIVED</th><th>BALANCE</th><th>STATUS</th></tr></thead><tbody>{feeInvoices.map(item=>{const received=item.payments.reduce((total:number,payment:any)=>total+Number(payment.amount),0);const balance=Math.max(0,Number(item.amount)-received);return <tr key={item.id}><td><strong>{item.student?item.student.first_name+' '+(item.student.last_name??''):'Student'}</strong><div className="student-count">{item.student?.admission_number??''}</div></td><td>{item.invoice_number}<div className="student-count">{item.title}</div></td><td>{item.due_date}</td><td>₹{Number(item.amount).toLocaleString('en-IN')}</td><td>₹{received.toLocaleString('en-IN')}</td><td>₹{balance.toLocaleString('en-IN')}</td><td>{item.status}</td></tr>})}</tbody></table>{!loading&&!feeInvoices.length&&<div className="empty-state">No fee invoices for this school yet.</div>}</div>
    </section>}
    {section==='library'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2>Cross-school library circulation</h2><p>View a school’s issued books, identify overdue loans and record returns. The database copy-counter trigger updates availability; each return is audit logged.</p></div></div>
      <label className="wizard-field">School<select required value={selectedSchool} onChange={event=>setSelectedSchool(event.target.value)}><option value="">Select school</option>{rows.map(row=><option key={row.school_id} value={row.school_id}>{row.school_name} · {row.school_code??row.school_status}</option>)}</select></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Circulation register · {selectedName}</h2><p>{libraryLoans.filter(item=>item.status==='issued').length} currently issued · {libraryLoans.filter(item=>item.status==='issued'&&item.due_on<new Date().toISOString().slice(0,10)).length} overdue.</p></div><button className="secondary-button" onClick={()=>void loadLibraryLoans()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh list</button></div>
      <div className="table-scroll"><table><thead><tr><th>BOOK</th><th>STUDENT</th><th>ISSUED</th><th>DUE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{libraryLoans.map(item=><tr key={item.id}><td><strong>{item.book?.title??'Book'}</strong><div className="student-count">{item.book?.author??item.book?.isbn??''}</div></td><td><strong>{item.student?item.student.first_name+' '+(item.student.last_name??''):'Student'}</strong><div className="student-count">{item.student?.admission_number??''}</div></td><td>{new Date(item.issued_at).toLocaleDateString('en-IN')}</td><td>{item.due_on}</td><td>{item.status==='issued'&&item.due_on<new Date().toISOString().slice(0,10)?'Overdue':item.status}</td><td>{item.status==='issued'?<button className="secondary-button" disabled={saving} onClick={()=>void returnPlatformLibraryLoan(item.id)}>Record return</button>:'—'}</td></tr>)}</tbody></table>{!loading&&!libraryLoans.length&&<div className="empty-state">No library loans for this school yet.</div>}</div>
    </section>}
    {section==='transport'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2>Cross-school transport assignments</h2><p>Review the selected school’s student-to-route register and deactivate an assignment when required. Every change is audit logged.</p></div></div>
      <label className="wizard-field">School<select required value={selectedSchool} onChange={event=>setSelectedSchool(event.target.value)}><option value="">Select school</option>{rows.map(row=><option key={row.school_id} value={row.school_id}>{row.school_name} · {row.school_code??row.school_status}</option>)}</select></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Student route register · {selectedName}</h2><p>{transportAssignments.filter(item=>item.is_active).length} active of {transportAssignments.length} latest assignments (maximum 200).</p></div><button className="secondary-button" onClick={()=>void loadTransportAssignments()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh list</button></div>
      <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>ROUTE</th><th>VEHICLE</th><th>PICKUP / DROP</th><th>START</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{transportAssignments.map(item=><tr key={item.id}><td><strong>{item.student?item.student.first_name+' '+(item.student.last_name??''):'Student'}</strong><div className="student-count">{item.student?.admission_number??''}</div></td><td>{item.route?item.route.route_code+' · '+item.route.route_name:'Route'}</td><td>{item.vehicle?.registration_number??'—'}</td><td>{item.pickup_point}{item.dropoff_point?' → '+item.dropoff_point:''}</td><td>{item.starts_on}</td><td>{item.is_active?'Active':'Inactive'}</td><td>{item.is_active?<button className="secondary-button" disabled={saving} onClick={()=>void deactivatePlatformAssignment(item.id)}>Deactivate</button>:'—'}</td></tr>)}</tbody></table>{!loading&&!transportAssignments.length&&<div className="empty-state">No transport assignments for this school yet.</div>}</div>
    </section>}
    {section==='hr'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2>Cross-school leave management</h2><p>Review pending staff leave requests in the selected school. Decisions are verified and audit logged server-side.</p></div></div>
      <label className="wizard-field">School<select required value={selectedSchool} onChange={event=>setSelectedSchool(event.target.value)}><option value="">Select school</option>{rows.map(row=><option key={row.school_id} value={row.school_id}>{row.school_name} · {row.school_code??row.school_status}</option>)}</select></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Payroll summaries · {selectedName}</h2><p>Read-only payroll run totals. Individual salary records and payment references are not exposed in this platform summary.</p></div><button className="secondary-button" onClick={()=>void loadPayrollRuns()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh payroll</button></div>
      <div className="table-scroll"><table><thead><tr><th>PAY PERIOD</th><th>PAY DATE</th><th>STAFF</th><th>BASIC + ALLOWANCES</th><th>DEDUCTIONS</th><th>NET PAY</th><th>PAID</th><th>STATUS</th></tr></thead><tbody>{payrollRuns.map(item=><tr key={item.id}><td>{item.period_start} – {item.period_end}</td><td>{item.pay_date}</td><td>{item.staff_count}</td><td>₹{(Number(item.basic_pay)+Number(item.allowances)).toLocaleString('en-IN')}</td><td>₹{Number(item.deductions).toLocaleString('en-IN')}</td><td><strong>₹{Number(item.net_pay).toLocaleString('en-IN')}</strong></td><td>{item.paid_count}/{item.staff_count}</td><td>{item.status}</td></tr>)}</tbody></table>{!loading&&!payrollRuns.length&&<div className="empty-state">No payroll runs for this school yet.</div>}</div>
      <label className="wizard-field">Review note (optional)<input maxLength={2000} value={reviewNote} onChange={event=>setReviewNote(event.target.value)} placeholder="Add a note for the staff member"/></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Staff leave register · {selectedName}</h2><p>{leaveRequests.length} latest requests (maximum 100).</p></div><button className="secondary-button" onClick={()=>void loadLeaveRequests()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh list</button></div>
      <div className="table-scroll"><table><thead><tr><th>STAFF</th><th>LEAVE TYPE</th><th>DATES</th><th>REASON</th><th>STATUS</th><th>REVIEW</th></tr></thead><tbody>{leaveRequests.map(item=><tr key={item.id}><td><strong>{item.staff?.full_name??'Staff member'}</strong><div className="student-count">{item.staff?.role??''}</div></td><td>{item.leave_type}</td><td>{item.starts_on} – {item.ends_on}</td><td>{item.reason??'—'}</td><td>{item.status}</td><td>{item.status==='pending'?<span className="admissions-actions"><button className="secondary-button" disabled={saving} onClick={()=>void reviewLeaveRequest(item.id,'approved')}><Check size={14}/> Approve</button><button className="secondary-button" disabled={saving} onClick={()=>void reviewLeaveRequest(item.id,'rejected')}><X size={14}/> Reject</button></span>:item.review_note??'—'}</td></tr>)}</tbody></table>{!loading&&!leaveRequests.length&&<div className="empty-state">No leave requests for this school yet.</div>}</div>
    </section>}
    {section==='communication'&&<section className="panel admissions-panel"><div className="panel-heading"><div><h2><MessageCircle size={17}/> School announcements</h2><p>Publish or save a draft for one selected school. Every create action is recorded in the audit log.</p></div></div>
      <label className="wizard-field">School<select required value={selectedSchool} onChange={event=>setSelectedSchool(event.target.value)}><option value="">Select school</option>{rows.map(row=><option key={row.school_id} value={row.school_id}>{row.school_name} · {row.school_code??row.school_status}</option>)}</select></label>
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Parent–teacher conversations · {selectedName}</h2><p>Conversation oversight only: subjects, participants, status and message counts. Message contents are not exposed in the Super Admin workspace.</p></div><button className="secondary-button" onClick={()=>void loadParentConversations()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh conversations</button></div>
      <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>PARENT</th><th>TEACHER</th><th>SUBJECT</th><th>MESSAGES</th><th>STATUS</th><th>LAST UPDATED</th></tr></thead><tbody>{parentConversations.map(item=><tr key={item.id}><td><strong>{item.student?item.student.first_name+' '+(item.student.last_name??''):'Student'}</strong></td><td>{item.student?.admission_number??'—'}</td><td>{item.parent?.full_name??'Parent'}</td><td>{item.teacher?.full_name??'Teacher'}</td><td>{item.subject}</td><td>{item.message_count}</td><td>{item.status}</td><td>{new Date(item.updated_at).toLocaleString('en-IN')}</td></tr>)}</tbody></table>{!loading&&!parentConversations.length&&<div className="empty-state">No parent–teacher conversations for this school yet.</div>}</div>
      {selectedSchool?<form className="admission-form" onSubmit={saveAnnouncement}>
        <label className="wizard-field">Announcement title<input required maxLength={180} value={form.title} onChange={event=>setForm({...form,title:event.target.value})}/></label>
        <label className="wizard-field">Message<textarea required maxLength={12000} rows={5} value={form.body} onChange={event=>setForm({...form,body:event.target.value})}/></label>
        <div className="wizard-field"><span>Audience</span><div className="audience-options">{announcementAudiences.map(([role,label])=><label className="audience-option" key={role}><input type="checkbox" checked={form.audience.includes(role)} onChange={event=>setForm({...form,audience:event.target.checked?[...form.audience,role]:form.audience.filter(value=>value!==role)})}/>{label}</label>)}</div></div>
        <label className="wizard-field">Action<select value={form.status} onChange={event=>setForm({...form,status:event.target.value as 'draft'|'published'})}><option value="draft">Save as draft</option><option value="published">Publish now</option></select></label>
        <div className="admission-form-actions"><button className="primary-button" disabled={saving||!form.audience.length}>{saving?'Saving…':form.status==='published'?'Publish announcement':'Save draft'}</button></div>
      </form>:<div className="empty-state">Register a school before creating school announcements.</div>}
      <div className="panel-heading" style={{marginTop:20}}><div><h2>Recent announcements · {selectedName}</h2><p>{announcements.length} latest records (maximum 50).</p></div><button className="secondary-button" onClick={()=>void loadAnnouncements()} disabled={!selectedSchool}><RefreshCw size={14}/> Refresh list</button></div>
      <div className="table-scroll"><table><thead><tr><th>TITLE</th><th>AUDIENCE</th><th>STATUS</th><th>CREATED</th></tr></thead><tbody>{announcements.map(item=><tr key={item.id}><td><strong>{item.title}</strong><div className="student-count">{item.body}</div></td><td>{item.audience.map((role:string)=>announcementAudiences.find(([key])=>key===role)?.[1]??role).join(', ')}</td><td>{item.status}</td><td>{new Date(item.created_at).toLocaleString('en-IN')}</td></tr>)}</tbody></table>{!loading&&!announcements.length&&<div className="empty-state">No announcements for this school yet.</div>}</div>
    </section>}
    <section className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>School-level metrics</h2><p>Aggregated counts only. Individual student, parent and staff records remain protected inside each school workspace.</p></div><strong>{rows.length} schools</strong></div>
      <div className="table-scroll"><table><thead><tr><th>SCHOOL</th><th>STATUS</th>{metricKeys.map(k=><th key={k}>{labels[k]??k}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.school_id}><td><strong>{r.school_name}</strong><div className="student-count">{r.school_code??''}</div></td><td>{r.school_status}</td>{metricKeys.map(k=><td key={k}>{Number(r.metrics[k]??0).toLocaleString('en-IN')}</td>)}</tr>)}</tbody></table>{loading&&<div className="empty-state">Loading secure platform summaries…</div>}{!loading&&!rows.length&&!error&&<div className="empty-state">No schools are registered yet.</div>}</div>
    </section>
  </main>
}
