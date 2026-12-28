import {useCallback,useEffect,useState} from 'react'
import {CalendarDays,RefreshCw,BookOpen} from 'lucide-react'
import {supabase} from '../lib/supabase'
import TeacherExamMarks from './TeacherExamMarks'
import AnnouncementsWorkspace from '../communication/AnnouncementsWorkspace'
import AttendanceWorkspace from '../attendance/AttendanceWorkspace'
import { HomeworkWorkspace, ParentTeacherMessagingWorkspace } from '../workflows/OperationalWorkspaces'
type Assignment={id:string;class_id:string;subject_id:string;subjects?:{name:string}|null;classes?:{name:string}|null}
type Slot={id:string;class_subject_id:string;day_of_week:number;starts_at:string;ends_at:string;room:string|null;section_id:string|null}
const days=['','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
export default function TeacherWorkspace({fullName,schoolId}:{fullName:string;schoolId:string}){
 const [assignments,setAssignments]=useState<Assignment[]>([]),[slots,setSlots]=useState<Slot[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:auth}=await supabase.auth.getUser()
  if(!auth.user){setError('Your session has expired. Sign in again.');setLoading(false);return}
  const {data:a,error:e}=await supabase.from('class_subjects').select('id,class_id,subject_id,subjects(name),classes(name)').eq('school_id',schoolId).eq('teacher_id',auth.user.id)
  if(e){setError(e.message);setLoading(false);return}
  const list=(a??[]) as unknown as Assignment[];setAssignments(list)
  const ids=list.map(x=>x.id)
  if(ids.length){const {data:t,error:te}=await supabase.from('timetable_entries').select('id,class_subject_id,day_of_week,starts_at,ends_at,room,section_id').eq('school_id',schoolId).in('class_subject_id',ids).order('day_of_week').order('starts_at');if(te)setError(te.message);else setSlots((t??[]) as Slot[])}else setSlots([])
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 const assignment=(id:string)=>assignments.find(a=>a.id===id)
 return <><nav className="school-workspace-nav"><div className="school-nav-brand"><strong>SoulNova</strong><small>Teacher workspace</small></div><div className="school-nav-links"><a href="#teacher-dashboard">Dashboard</a><a href="#teacher-classes">My classes</a><a href="#teacher-attendance">Attendance</a><a href="#teacher-timetable">Timetable</a><a href="#teacher-exams">Examinations</a><a href="#teacher-notices">Notices</a><a href="#teacher-homework">Homework</a><a href="#teacher-messages">Messages</a></div><button className="secondary-button school-nav-logout" onClick={()=>void supabase?.auth.signOut()}>Sign out</button></nav><div className="workspace-topbar"><div><span className="workspace-topbar-title">Teacher workspace</span><span className="workspace-topbar-subtitle">Assigned classes and learning</span></div><div className="workspace-topbar-user"><span>{fullName}</span><span className="workspace-avatar">{fullName.slice(0,1).toUpperCase()}</span></div></div><main id="teacher-dashboard" className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • TEACHER WORKSPACE</div><h1>My teaching dashboard</h1><p>Welcome, {fullName}. Your assigned subjects and timetable.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 {error&&<div className="wizard-error" role="alert">{error}</div>}
 <section className="admissions-metrics"><article className="metric-card"><span>Assigned classes</span><strong>{new Set(assignments.map(a=>a.class_id)).size}</strong></article><article className="metric-card"><span>Assigned subjects</span><strong>{assignments.length}</strong></article><article className="metric-card"><span>Scheduled periods</span><strong>{slots.length}</strong></article><article className="metric-card"><span>School scope</span><strong>Assigned</strong></article></section>
 <section id="teacher-classes" className="panel admissions-panel"><div className="panel-heading"><div><h2><BookOpen size={17}/> My teaching assignments</h2><p>Only assignments linked to your authenticated teacher profile are listed.</p></div></div><div className="table-scroll"><table><thead><tr><th>CLASS</th><th>SUBJECT</th><th>WEEKLY PERIODS</th></tr></thead><tbody>{assignments.map(a=><tr key={a.id}><td>{a.classes?.name??'Class'}</td><td>{a.subjects?.name??'Subject'}</td><td>{slots.filter(s=>s.class_subject_id===a.id).length}</td></tr>)}</tbody></table>{loading?<div className="empty-state">Loading assignments…</div>:assignments.length===0?<div className="empty-state">No teaching assignments are linked to your account yet.</div>:null}</div></section>
 <section id="teacher-timetable" className="panel admissions-panel" style={{marginTop:16}}><div className="panel-heading"><div><h2><CalendarDays size={17}/> My timetable</h2><p>Schedule entries for your assigned class subjects.</p></div></div><div className="table-scroll"><table><thead><tr><th>DAY</th><th>TIME</th><th>CLASS</th><th>SUBJECT</th><th>ROOM</th></tr></thead><tbody>{slots.map(s=><tr key={s.id}><td>{days[s.day_of_week]}</td><td>{s.starts_at.slice(0,5)}–{s.ends_at.slice(0,5)}</td><td>{assignment(s.class_subject_id)?.classes?.name??'Class'}</td><td>{assignment(s.class_subject_id)?.subjects?.name??'Subject'}</td><td>{s.room??'—'}</td></tr>)}</tbody></table>{!loading&&slots.length===0?<div className="empty-state">No timetable periods are scheduled for your assignments.</div>:null}</div></section><AttendanceWorkspace schoolId={schoolId} fullName={fullName} teacherOnly/><main className="admissions-shell"><TeacherExamMarks schoolId={schoolId}/></main><div id="teacher-homework"><HomeworkWorkspace schoolId={schoolId} fullName={fullName}/></div><div id="teacher-messages"><ParentTeacherMessagingWorkspace schoolId={schoolId} fullName={fullName} role="teacher"/></div><AnnouncementsWorkspace schoolId={schoolId} fullName={fullName} role="teacher"/><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Teacher workspace</span></footer></main></>
}
