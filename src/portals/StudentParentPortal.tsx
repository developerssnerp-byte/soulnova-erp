import {useCallback,useEffect,useState} from 'react'
import {CalendarCheck,LogOut,RefreshCw,WalletCards} from 'lucide-react'
import {supabase} from '../lib/supabase'
import AnnouncementsWorkspace from '../communication/AnnouncementsWorkspace'
import { ReportCardWorkspace, ParentTeacherMessagingWorkspace } from '../workflows/OperationalWorkspaces'
import ParentWhatsAppConsent from '../communication/ParentWhatsAppConsent'
type LinkRow={student_id:string}
type Student={id:string;admission_number:string;first_name:string;last_name:string|null;date_of_birth:string|null;guardian_name:string|null}
type Enrollment={student_id:string;academic_year_id:string;class_id:string;section_id:string|null;roll_number:string|null;status:string}
type Invoice={id:string;student_id:string;invoice_number:string;title:string;amount:number;due_date:string;status:string}
type Payment={invoice_id:string;amount:number}
type Attendance={student_id:string;status:string;created_at:string}
type ExamResult={id:string;student_id:string;exam_name:string;subject_name:string;marks_obtained:number|null;max_marks:number;result_status:string}
type TimetableSlot={id:string;student_id:string;subject_name:string;day_of_week:number;starts_at:string;ends_at:string;room:string|null}
type Book={id:string;title:string;author:string;category:string|null;available_copies:number}
type Label={id:string;name:string}
export default function StudentParentPortal({schoolId,fullName,role}:{schoolId:string;fullName:string;role:'student'|'parent'}){
 const [students,setStudents]=useState<Student[]>([]),[enrollments,setEnrollments]=useState<Enrollment[]>([]),[invoices,setInvoices]=useState<Invoice[]>([]),[payments,setPayments]=useState<Payment[]>([]),[attendance,setAttendance]=useState<Attendance[]>([])
 const [years,setYears]=useState<Label[]>([]),[classes,setClasses]=useState<Label[]>([]),[sections,setSections]=useState<Label[]>([])
 const [examResults,setExamResults]=useState<ExamResult[]>([]),[timetable,setTimetable]=useState<TimetableSlot[]>([]),[books,setBooks]=useState<Book[]>([])
 const [loading,setLoading]=useState(true),[error,setError]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:auth}=await supabase.auth.getUser()
  if(!auth.user){setError('Your session has expired.');setLoading(false);return}
  const {data:links,error:linkError}=await supabase.from('student_profile_links').select('student_id').eq('school_id',schoolId).eq('profile_id',auth.user.id).eq('relationship',role)
  if(linkError){setError(linkError.message);setLoading(false);return}
  const ids=((links??[]) as LinkRow[]).map(x=>x.student_id)
  if(!ids.length){setStudents([]);setEnrollments([]);setInvoices([]);setPayments([]);setAttendance([]);setExamResults([]);setTimetable([]);setBooks([]);setLoading(false);return}
  const [s,e,i,a,y,c,se]=await Promise.all([
   supabase.from('students').select('id,admission_number,first_name,last_name,date_of_birth,guardian_name').eq('school_id',schoolId).in('id',ids),
   supabase.from('student_enrollments').select('student_id,academic_year_id,class_id,section_id,roll_number,status').eq('school_id',schoolId).in('student_id',ids).order('enrolled_on',{ascending:false}),
   supabase.from('fee_invoices').select('id,student_id,invoice_number,title,amount,due_date,status').eq('school_id',schoolId).in('student_id',ids).order('due_date'),
   supabase.from('attendance_records').select('student_id,status,created_at').eq('school_id',schoolId).in('student_id',ids).order('created_at',{ascending:false}).limit(500),
   supabase.from('academic_years').select('id,name').eq('school_id',schoolId),
   supabase.from('classes').select('id,name').eq('school_id',schoolId),
   supabase.from('sections').select('id,name').eq('school_id',schoolId)
  ])
  const failed=[s,e,i,a,y,c,se].find(x=>x.error)
  if(failed?.error){setError(failed.error.message);setLoading(false);return}
  const inv=(i.data??[]) as Invoice[]
  const {data:p,error:pe}=await supabase.from('fee_payments').select('invoice_id,amount').eq('school_id',schoolId).in('invoice_id',inv.map(x=>x.id))
  if(pe)setError(pe.message)
  const [resultsData,timetableData,bookData]=await Promise.all([
   supabase.from('published_student_exam_results').select('id,student_id,exam_name,subject_name,marks_obtained,max_marks,result_status').eq('school_id',schoolId).in('student_id',ids).order('exam_date',{ascending:false}),
   supabase.from('student_portal_timetable').select('id,student_id,subject_name,day_of_week,starts_at,ends_at,room').eq('school_id',schoolId).in('student_id',ids).order('day_of_week').order('starts_at'),
   supabase.from('library_books').select('id,title,author,category,available_copies').eq('school_id',schoolId).order('title').limit(100)
  ])
  if(resultsData.error)setError(resultsData.error.message)
  if(timetableData.error)setError(timetableData.error.message)
  if(bookData.error)setError(bookData.error.message)
  setStudents((s.data??[]) as Student[]);setEnrollments((e.data??[]) as Enrollment[]);setInvoices(inv);setPayments((p??[]) as Payment[]);setAttendance((a.data??[]) as Attendance[]);setExamResults((resultsData.data??[]) as ExamResult[]);setTimetable((timetableData.data??[]) as TimetableSlot[]);setBooks((bookData.data??[]) as Book[]);setYears((y.data??[]) as Label[]);setClasses((c.data??[]) as Label[]);setSections((se.data??[]) as Label[])
  setLoading(false)
 },[schoolId,role])
 useEffect(()=>{void load()},[load])
 const paid:Record<string,number>={};payments.forEach(p=>paid[p.invoice_id]=(paid[p.invoice_id]||0)+Number(p.amount))
 return <><nav className="school-workspace-nav"><div className="school-nav-brand"><strong>SoulNova</strong><small>{role} portal</small></div><div className="school-nav-links"><a href={'#portal-profile-'+(students[0]?.id??'profile')}>Dashboard</a><a href={'#portal-timetable-'+(students[0]?.id??'profile')}>Timetable</a><a href={'#portal-fees-'+(students[0]?.id??'profile')}>Fee payments</a><a href={'#portal-results-'+(students[0]?.id??'profile')}>Exam results</a><a href={'#portal-library-'+(students[0]?.id??'profile')}>Library</a><a href={'#portal-attendance-'+(students[0]?.id??'profile')}>Attendance</a><a href="#portal-notices">Notices</a></div><button className="secondary-button school-nav-logout" onClick={()=>void supabase?.auth.signOut()}>Sign out</button></nav><div className="workspace-topbar"><div><span className="workspace-topbar-title">{role==='parent'?'Parent portal':'Student portal'}</span><span className="workspace-topbar-subtitle">School information and services</span></div><div className="workspace-topbar-user"><span>{fullName}</span><span className="workspace-avatar">{fullName.slice(0,1).toUpperCase()}</span></div></div><main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • {role.toUpperCase()} PORTAL</div><h1>{role==='parent'?'Family dashboard':'Student dashboard'}</h1><p>Welcome, {fullName}. Your verified linked records.</p></div><div className="admissions-actions"><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button><button className="secondary-button" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></div></header>
 {error&&<div className="wizard-error" role="alert">{error}</div>}
 {!loading&&students.length===0?<section className="panel admissions-panel"><h2>Student profile not linked yet</h2><p>Your account is active, but a school administrator has not linked it to a student record. Ask your school office to complete verified account linking.</p></section>:students.map(student=>{const enrol=enrollments.find(x=>x.student_id===student.id);const studentInvoices=invoices.filter(x=>x.student_id===student.id);const balance=studentInvoices.reduce((n,x)=>n+Math.max(0,Number(x.amount)-(paid[x.id]||0)),0);const records=attendance.filter(x=>x.student_id===student.id);const present=records.filter(x=>x.status==='present'||x.status==='late').length;return <section id={`portal-profile-${student.id}`} className="panel admissions-panel portal-student-card" key={student.id}><div className="panel-heading"><div><h2>{student.first_name} {student.last_name??''}</h2><p>Admission number: {student.admission_number}</p></div><span className="plan-pill">{enrol?.status??'Not enrolled'}</span></div><div className="portal-summary-grid"><div><span>Class</span><strong>{classes.find(x=>x.id===enrol?.class_id)?.name??'—'}{enrol?.section_id?' • '+(sections.find(x=>x.id===enrol.section_id)?.name??''):''}</strong></div><div><span>Academic year</span><strong>{years.find(x=>x.id===enrol?.academic_year_id)?.name??'—'}</strong></div><div><span>Roll number</span><strong>{enrol?.roll_number??'—'}</strong></div><div><span>Outstanding fees</span><strong>₹{balance.toLocaleString('en-IN')}</strong></div><div><span>Attendance entries</span><strong>{records.length}</strong></div><div><span>Present / late</span><strong>{present}</strong></div></div><div id={`portal-fees-${student.id}`} className="portal-section"><h3><WalletCards size={16}/> Fee invoices</h3><div className="table-scroll"><table><thead><tr><th>INVOICE</th><th>DESCRIPTION</th><th>DUE DATE</th><th>AMOUNT</th><th>PAID</th><th>STATUS</th></tr></thead><tbody>{studentInvoices.map(i=><tr key={i.id}><td>{i.invoice_number}</td><td>{i.title}</td><td>{new Date(i.due_date+'T00:00:00').toLocaleDateString('en-IN')}</td><td>₹{Number(i.amount).toLocaleString('en-IN')}</td><td>₹{(paid[i.id]||0).toLocaleString('en-IN')}</td><td>{i.status}</td></tr>)}</tbody></table>{studentInvoices.length===0&&<div className="empty-state">No fee invoices available.</div>}</div></div><div id={`portal-results-${student.id}`} className="portal-section"><h3>Exam results</h3><div className="table-scroll"><table><thead><tr><th>EXAM</th><th>SUBJECT</th><th>MARKS</th><th>MAXIMUM</th><th>STATUS</th></tr></thead><tbody>{examResults.filter(r=>r.student_id===student.id).map(r=><tr key={r.id}><td>{r.exam_name}</td><td>{r.subject_name}</td><td>{r.marks_obtained??'—'}</td><td>{r.max_marks}</td><td>{r.result_status}</td></tr>)}</tbody></table>{examResults.filter(r=>r.student_id===student.id).length===0&&<div className="empty-state">No published exam results available.</div>}</div></div><div id={`portal-timetable-${student.id}`} className="portal-section"><h3>Weekly timetable</h3><div className="table-scroll"><table><thead><tr><th>DAY</th><th>TIME</th><th>SUBJECT</th><th>ROOM</th></tr></thead><tbody>{timetable.filter(t=>t.student_id===student.id).map(t=><tr key={t.id}><td>{['','Mon','Tue','Wed','Thu','Fri','Sat','Sun'][t.day_of_week]}</td><td>{t.starts_at.slice(0,5)}–{t.ends_at.slice(0,5)}</td><td>{t.subject_name}</td><td>{t.room??'—'}</td></tr>)}</tbody></table>{timetable.filter(t=>t.student_id===student.id).length===0&&<div className="empty-state">No timetable available.</div>}</div></div><div id={`portal-library-${student.id}`} className="portal-section"><h3>Library catalogue</h3><div className="table-scroll"><table><thead><tr><th>BOOK</th><th>AUTHOR</th><th>CATEGORY</th><th>AVAILABLE</th></tr></thead><tbody>{books.slice(0,8).map(b=><tr key={b.id}><td>{b.title}</td><td>{b.author}</td><td>{b.category??'—'}</td><td>{b.available_copies}</td></tr>)}</tbody></table>{books.length===0&&<div className="empty-state">No library books listed.</div>}</div></div><div id={`portal-attendance-${student.id}`} className="portal-section"><h3><CalendarCheck size={16}/> Recent attendance</h3><div className="portal-attendance-list">{records.slice(0,8).map((r,i)=><div key={i}><span>{new Date(r.created_at).toLocaleDateString('en-IN')}</span><strong>{r.status.replace('_',' ')}</strong></div>)}{records.length===0&&<p>No attendance records available.</p>}</div></div></section>})}
 {students.length>0&&<ReportCardWorkspace fullName={fullName}/>}
 {role==='parent'&&<ParentWhatsAppConsent schoolId={schoolId}/>}
 {role==='parent'&&students.length>0&&<ParentTeacherMessagingWorkspace schoolId={schoolId} fullName={fullName} role="parent"/>}
 {loading&&<div className="empty-state">Loading your school records…</div>}<div id="portal-notices"><AnnouncementsWorkspace schoolId={schoolId} fullName={fullName} role={role}/></div><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Student and family portal</span></footer></main></>
}
