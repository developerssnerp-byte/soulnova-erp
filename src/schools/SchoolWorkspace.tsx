import { useState } from 'react'
import { BookOpen,CalendarCheck,GraduationCap,LogOut,Users,WalletCards } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AdmissionsWorkspace from '../admissions/AdmissionsWorkspace'
import AcademicWorkspace from '../academics/AcademicWorkspace'
import StudentWorkspace from '../students/StudentWorkspace'
import SectionWorkspace from '../academics/SectionWorkspace'
import AttendanceWorkspace from '../attendance/AttendanceWorkspace'
import FinanceWorkspace from '../finance/FinanceWorkspace'
type Role='school_admin'|'principal'|'accountant'
type Page='admissions'|'academics'|'sections'|'students'|'attendance'|'finance'
type Props={schoolId:string;role:Role;fullName:string}
export default function SchoolWorkspace({schoolId,role,fullName}:Props){
 const [page,setPage]=useState<Page>(role==='accountant'?'finance':'admissions')
 const financeOnly=role==='accountant'
 return <><nav className="school-workspace-nav"><div className="school-nav-brand"><span className="school-nav-mark">SN</span><strong>SoulNova</strong><small>{role.replace('_',' ')}</small></div><div className="school-nav-links">
 {!financeOnly&&<><button className={page==='admissions'?'selected':''} onClick={()=>setPage('admissions')}><BookOpen size={16}/> Admissions</button><button className={page==='academics'?'selected':''} onClick={()=>setPage('academics')}><GraduationCap size={16}/> Academics</button><button className={page==='sections'?'selected':''} onClick={()=>setPage('sections')}><GraduationCap size={16}/> Sections</button><button className={page==='students'?'selected':''} onClick={()=>setPage('students')}><Users size={16}/> Students</button><button className={page==='attendance'?'selected':''} onClick={()=>setPage('attendance')}><CalendarCheck size={16}/> Attendance</button></>}
 <button className={page==='finance'?'selected':''} onClick={()=>setPage('finance')}><WalletCards size={16}/> Finance</button>
 </div><button className="secondary-button school-nav-logout" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></nav>
 {page==='finance'?<FinanceWorkspace schoolId={schoolId} fullName={fullName}/>:page==='admissions'?<AdmissionsWorkspace schoolId={schoolId} role={role as 'school_admin'|'principal'} fullName={fullName}/>:page==='academics'?<AcademicWorkspace schoolId={schoolId} fullName={fullName}/>:page==='sections'?<SectionWorkspace schoolId={schoolId} fullName={fullName}/>:page==='students'?<StudentWorkspace schoolId={schoolId} fullName={fullName}/>:<AttendanceWorkspace schoolId={schoolId} fullName={fullName}/>}
 </>
}
