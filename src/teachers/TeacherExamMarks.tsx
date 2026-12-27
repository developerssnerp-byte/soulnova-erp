import {useEffect,useState} from 'react'
import {Save,RefreshCw} from 'lucide-react'
import {supabase} from '../lib/supabase'
type Assignment={id:string;class_id:string;subject_id:string;subjects?:{name:string}|null;classes?:{name:string}|null}
type ExamSubject={id:string;exam_id:string;class_subject_id:string;exam_date:string;max_marks:number}
type Exam={id:string;academic_year_id:string;name:string}
type Student={id:string;admission_number:string;first_name:string;last_name:string|null}
type Mark={student_id:string;marks_obtained:number|null;status:string}
export default function TeacherExamMarks({schoolId}:{schoolId:string}){
 const [assignments,setAssignments]=useState<Assignment[]>([]),[subjects,setSubjects]=useState<ExamSubject[]>([]),[exams,setExams]=useState<Exam[]>([])
 const [selected,setSelected]=useState(''),[students,setStudents]=useState<Student[]>([]),[marks,setMarks]=useState<Record<string,string>>({})
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 async function load(){
  if(!supabase)return;setLoading(true);setError('')
  const {data:auth}=await supabase.auth.getUser();if(!auth.user){setError('Session expired.');setLoading(false);return}
  const {data:a,error:e}=await supabase.from('class_subjects').select('id,class_id,subject_id,subjects(name),classes(name)').eq('school_id',schoolId).eq('teacher_id',auth.user.id)
  if(e){setError(e.message);setLoading(false);return}
  const list=(a??[]) as unknown as Assignment[];setAssignments(list)
  const ids=list.map(x=>x.id)
  if(!ids.length){setSubjects([]);setExams([]);setLoading(false);return}
  const {data:es,error:ese}=await supabase.from('exam_subjects').select('id,exam_id,class_subject_id,exam_date,max_marks').eq('school_id',schoolId).in('class_subject_id',ids)
  if(ese){setError(ese.message);setLoading(false);return}
  const examSubjects=(es??[]) as ExamSubject[];setSubjects(examSubjects)
  const examIds=[...new Set(examSubjects.map(x=>x.exam_id))]
  if(examIds.length){const {data:ex,error:xe}=await supabase.from('exams').select('id,academic_year_id,name').eq('school_id',schoolId).in('id',examIds);if(xe)setError(xe.message);else setExams((ex??[]) as Exam[])}
  setLoading(false)
 }
 useEffect(()=>{void load()},[schoolId])
 async function loadRoster(id:string){
  if(!supabase)return;setSelected(id);setStudents([]);setMarks({});setError('');setNotice('')
  const subject=subjects.find(x=>x.id===id),assignment=assignments.find(x=>x.id===subject?.class_subject_id),exam=exams.find(x=>x.id===subject?.exam_id)
  if(!subject||!assignment||!exam)return
  const {data:e,error:ee}=await supabase.from('student_enrollments').select('student_id').eq('school_id',schoolId).eq('academic_year_id',exam.academic_year_id).eq('class_id',assignment.class_id).eq('status','enrolled')
  if(ee){setError(ee.message);return}
  const ids=(e??[]).map(x=>x.student_id);if(!ids.length)return
  const [s,m]=await Promise.all([
   supabase.from('students').select('id,admission_number,first_name,last_name').eq('school_id',schoolId).in('id',ids).order('first_name'),
   supabase.from('exam_marks').select('student_id,marks_obtained,status').eq('school_id',schoolId).eq('exam_subject_id',id)
  ])
  if(s.error){setError(s.error.message);return}if(m.error){setError(m.error.message);return}
  setStudents((s.data??[]) as Student[]);const next:Record<string,string>={};((m.data??[]) as Mark[]).forEach(m=>next[m.student_id]=m.marks_obtained===null?'':String(m.marks_obtained));setMarks(next)
 }
 async function save(){
  if(!supabase||!selected||!students.length)return;setSaving(true);setError('')
  const {data:auth}=await supabase.auth.getUser()
  const rows=students.map(s=>({school_id:schoolId,exam_subject_id:selected,student_id:s.id,marks_obtained:marks[s.id]?.trim()?Number(marks[s.id]):null,status:marks[s.id]?.trim()?'marked':'absent',entered_by:auth.user?.id??null}))
  const {error:e}=await supabase.from('exam_marks').upsert(rows,{onConflict:'exam_subject_id,student_id'})
  setSaving(false);if(e)setError(e.message);else setNotice('Marks saved.')
 }
 const assignment=(id:string)=>assignments.find(x=>x.id===id)
 return <section id="teacher-exams" className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2>Exam mark entry</h2><p>Only exam subjects assigned to your teacher account are available.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 <div className="table-scroll"><table><thead><tr><th>EXAM</th><th>CLASS</th><th>SUBJECT</th><th>DATE</th><th>MAX</th><th/></tr></thead><tbody>{subjects.map(s=><tr key={s.id}><td>{exams.find(e=>e.id===s.exam_id)?.name??'Exam'}</td><td>{assignment(s.class_subject_id)?.classes?.name??'Class'}</td><td>{assignment(s.class_subject_id)?.subjects?.name??'Subject'}</td><td>{s.exam_date}</td><td>{s.max_marks}</td><td><button className="text-button" onClick={()=>void loadRoster(s.id)}>Enter marks</button></td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading assigned exam subjects…</div>:subjects.length===0?<div className="empty-state">No exam subjects are assigned to your classes.</div>:null}</div>
 {selected&&<div className="portal-section"><div className="panel-heading"><div><h3>Marks roster</h3><p>{students.length} enrolled students</p></div><button className="primary-button" disabled={saving||!students.length} onClick={()=>void save()}><Save size={15}/>{saving?'Saving…':'Save marks'}</button></div><div className="table-scroll"><table><thead><tr><th>ADMISSION NO.</th><th>STUDENT</th><th>MARKS</th><th>STATUS</th></tr></thead><tbody>{students.map(s=><tr key={s.id}><td>{s.admission_number}</td><td>{s.first_name} {s.last_name??''}</td><td><input type="number" min="0" step="0.5" max={subjects.find(x=>x.id===selected)?.max_marks} value={marks[s.id]??''} onChange={e=>setMarks(m=>({...m,[s.id]:e.target.value}))}/></td><td>{marks[s.id]?.trim()?'Marked':'Absent'}</td></tr>)}</tbody></table>{students.length===0&&<div className="empty-state">No enrolled students found.</div>}</div></div>}
 </section>
}
