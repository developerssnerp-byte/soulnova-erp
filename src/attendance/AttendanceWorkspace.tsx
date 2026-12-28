import {useCallback,useEffect,useState} from 'react'
import {CalendarCheck,RefreshCw,Save} from 'lucide-react'
import {supabase} from '../lib/supabase'
type Option={id:string;name:string}
type Student={id:string;first_name:string;last_name:string|null;admission_number:string}
type Enrollment={student_id:string}
type Mark={student_id:string;status:'present'|'absent'|'late'|'excused'|'half_day'}
type AttendanceRow={student_id:string;status:Mark['status']}
export default function AttendanceWorkspace({schoolId,fullName,teacherOnly=false}:{schoolId:string;fullName:string;teacherOnly?:boolean}){
 const [years,setYears]=useState<Option[]>([]),[classes,setClasses]=useState<Option[]>([]),[sections,setSections]=useState<Option[]>([]),[students,setStudents]=useState<Student[]>([])
 const [year,setYear]=useState(''),[classId,setClassId]=useState(''),[sectionId,setSectionId]=useState(''),[date,setDate]=useState(new Date().toISOString().slice(0,10))
 const [marks,setMarks]=useState<Record<string,Mark['status']>>({}),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 useEffect(()=>{if(!supabase)return;let active=true;(async()=>{const [y,c]=await Promise.all([
  supabase.from('academic_years').select('id,name').eq('school_id',schoolId).order('starts_on',{ascending:false}),
  supabase.from('classes').select('id,name').eq('school_id',schoolId).order('name')
 ]);if(!active)return;if(y.error)setError(y.error.message);else setYears((y.data??[]) as Option[]);if(c.error){setError(c.error.message);return}let visible=(c.data??[]) as Option[];if(teacherOnly){const {data:auth}=await supabase.auth.getUser();if(!auth.user){setError('Session expired.');return}const {data:assignments,error:e}=await supabase.from('class_subjects').select('class_id').eq('school_id',schoolId).eq('teacher_id',auth.user.id);if(e){setError(e.message);return}const assigned=new Set((assignments??[]).map(x=>x.class_id));visible=visible.filter(x=>assigned.has(x.id))}setClasses(visible)})();return()=>{active=false}},[schoolId,teacherOnly])
 useEffect(()=>{if(!supabase||!classId){setSections([]);setSectionId('');return}let active=true;supabase.from('sections').select('id,name').eq('school_id',schoolId).eq('class_id',classId).order('name').then(({data,error:e})=>{if(!active)return;if(e)setError(e.message);else setSections((data??[]) as Option[])});return()=>{active=false}},[schoolId,classId])
 const load=useCallback(async()=>{
  if(!supabase||!year||!classId)return
  setLoading(true);setError('');setNotice('')
  let list:Student[]=[]
  if(teacherOnly){
   let roster=supabase.from('teacher_student_roster').select('id,admission_number,first_name,last_name').eq('school_id',schoolId).eq('academic_year_id',year).eq('class_id',classId).eq('enrollment_status','enrolled')
   if(sectionId)roster=roster.eq('section_id',sectionId)
   const {data,error:e1}=await roster.order('first_name')
   if(e1){setError(e1.message);setLoading(false);return}
   list=(data??[]) as Student[]
  }else{
   let enrollmentQuery=supabase.from('student_enrollments').select('student_id').eq('school_id',schoolId).eq('academic_year_id',year).eq('class_id',classId).eq('status','enrolled')
   if(sectionId)enrollmentQuery=enrollmentQuery.eq('section_id',sectionId)
   const {data:enrollments,error:e1}=await enrollmentQuery
   if(e1){setError(e1.message);setLoading(false);return}
   const ids=((enrollments??[]) as Enrollment[]).map(x=>x.student_id)
   if(!ids.length){setStudents([]);setMarks({});setLoading(false);return}
   const {data:s,error:e2}=await supabase.from('students').select('id,first_name,last_name,admission_number').eq('school_id',schoolId).in('id',ids).order('first_name')
   if(e2){setError(e2.message);setLoading(false);return}
   list=(s??[]) as Student[]
  }
  if(!list.length){setStudents([]);setMarks({});setLoading(false);return}
  setStudents(list)
  let sessionQuery=supabase.from('attendance_sessions').select('id').eq('school_id',schoolId).eq('academic_year_id',year).eq('class_id',classId).eq('attendance_date',date).eq('period_label','Full day')
  sessionQuery=sectionId?sessionQuery.eq('section_id',sectionId):sessionQuery.is('section_id',null)
  const {data:session,error:sessionError}=await sessionQuery.maybeSingle()
  if(sessionError){setError(sessionError.message);setLoading(false);return}
  if(session){const {data:records,error:recordError}=await supabase.from('attendance_records').select('student_id,status').eq('school_id',schoolId).eq('session_id',session.id);if(recordError)setError(recordError.message);else{const next:Record<string,Mark['status']>={};((records??[]) as AttendanceRow[]).forEach((r)=>{next[r.student_id]=r.status});list.forEach(s=>{if(!next[s.id])next[s.id]='present'});setMarks(next)}}else{const next:Record<string,Mark['status']>={};list.forEach(s=>next[s.id]='present');setMarks(next)}
  setLoading(false)
 },[schoolId,year,classId,sectionId,date,teacherOnly])
 async function save(){
  if(!supabase||!year||!classId||!students.length)return
  setSaving(true);setError('');setNotice('')
  const {data:auth}=await supabase.auth.getUser()
  let find=supabase.from('attendance_sessions').select('id').eq('school_id',schoolId).eq('academic_year_id',year).eq('class_id',classId).eq('attendance_date',date).eq('period_label','Full day')
  find=sectionId?find.eq('section_id',sectionId):find.is('section_id',null)
  const {data:existing,error:findError}=await find.maybeSingle()
  if(findError){setError(findError.message);setSaving(false);return}
  let sessionId=existing?.id
  if(!sessionId){const {data:created,error:createError}=await supabase.from('attendance_sessions').insert({school_id:schoolId,academic_year_id:year,class_id:classId,section_id:sectionId||null,attendance_date:date,period_label:'Full day',marked_by:auth.user?.id??null}).select('id').single();if(createError||!created){setError(createError?.message||'Could not create attendance session.');setSaving(false);return}sessionId=created.id}
  const records=students.map(s=>({school_id:schoolId,session_id:sessionId,student_id:s.id,status:marks[s.id]||'present',marked_by:auth.user?.id??null}))
  const {error:saveError}=await supabase.from('attendance_records').upsert(records,{onConflict:'session_id,student_id'})
  setSaving(false);if(saveError)setError(saveError.message);else setNotice('Attendance saved successfully.')
 }
 return <main id={teacherOnly?"teacher-attendance":undefined} className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Attendance</h1><p>Welcome, {fullName}. Mark daily attendance for enrolled students.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Load roster</button></header>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2><CalendarCheck size={17}/> Daily attendance</h2><p>Choose academic year, class, section and date.</p></div></div>
 <div className="attendance-filters"><label className="wizard-field">Academic year<select value={year} onChange={e=>setYear(e.target.value)}><option value="">Select year</option>{years.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="wizard-field">Class<select value={classId} onChange={e=>setClassId(e.target.value)}><option value="">Select class</option>{classes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="wizard-field">Section<select value={sectionId} onChange={e=>setSectionId(e.target.value)}><option value="">All / no section</option>{sections.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="wizard-field">Date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="primary-button" disabled={!year||!classId||loading} onClick={()=>void load()}>Load students</button></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 <div className="table-scroll"><table><thead><tr><th>ADMISSION NO.</th><th>STUDENT</th><th>ATTENDANCE STATUS</th></tr></thead><tbody>{students.map(s=><tr key={s.id}><td>{s.admission_number}</td><td>{s.first_name} {s.last_name??''}</td><td><select aria-label={'Attendance for '+s.first_name} value={marks[s.id]||'present'} onChange={e=>setMarks(m=>({...m,[s.id]:e.target.value as Mark['status']}))}><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="excused">Excused</option><option value="half_day">Half day</option></select></td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading class roster…</div>:students.length===0?<div className="empty-state">Select a year and class to load enrolled students.</div>:null}</div>
 {students.length>0&&<div className="admission-form-actions"><button className="primary-button" disabled={saving} onClick={()=>void save()}><Save size={15}/>{saving?'Saving…':'Save attendance'}</button></div>}
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Attendance administration</span></footer></main>
}
