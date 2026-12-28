import { useState } from 'react'
import { BookOpen,CalendarCheck,GraduationCap,LogOut,Users,WalletCards,UserRound,Truck,ClipboardList,Bell } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AdmissionsWorkspace from '../admissions/AdmissionsWorkspace'
import AcademicWorkspace from '../academics/AcademicWorkspace'
import StudentWorkspace from '../students/StudentWorkspace'
import SectionWorkspace from '../academics/SectionWorkspace'
import AttendanceWorkspace from '../attendance/AttendanceWorkspace'
import TimetableWorkspace from '../academics/TimetableWorkspace'
import FinanceWorkspace from '../finance/FinanceWorkspace'
import StaffWorkspace from '../hr/StaffWorkspace'
import PayrollWorkspace from '../hr/PayrollWorkspace'
import LibraryWorkspace from '../library/LibraryWorkspace'
import TransportWorkspace from '../transport/TransportWorkspace'
import StudentLinkWorkspace from '../students/StudentLinkWorkspace'
import ExaminationWorkspace from '../exams/ExaminationWorkspace'
import AnnouncementsWorkspace from '../communication/AnnouncementsWorkspace'
import ReportsWorkspace from '../reports/ReportsWorkspace'
import UserDirectory from '../users/UserDirectory'
import { TransportAssignmentsWorkspace, LeaveManagementWorkspace, ReportCardWorkspace } from '../workflows/OperationalWorkspaces'
type Role='school_admin'|'principal'|'accountant'|'hr_manager'|'librarian'|'transport_manager'
type Page='admissions'|'academics'|'sections'|'students'|'attendance'|'finance'|'staff'|'timetable'|'library'|'transport'|'links'|'exams'|'payroll'|'announcements'|'reports'|'users'|'leave'|'transportAssignments'
type Props={schoolId:string;role:Role;fullName:string}
export default function SchoolWorkspace({schoolId,role,fullName}:Props){
 const [page,setPage]=useState<Page>(role==='accountant'?'finance':role==='hr_manager'?'staff':role==='librarian'?'library':role==='transport_manager'?'transport':'admissions')
 const financeOnly=role==='accountant'
 const hrOnly=role==='hr_manager'
 const librarianOnly=role==='librarian'
 const transportOnly=role==='transport_manager'
 return <><nav className="school-workspace-nav"><div className="school-nav-brand"><strong>SoulNova</strong><small>{role.replace('_',' ')}</small></div><div className="school-nav-links">
 {!financeOnly&&!hrOnly&&!librarianOnly&&!transportOnly&&<><button className={page==='admissions'?'selected':''} onClick={()=>setPage('admissions')}><BookOpen size={16}/> Admissions</button><button className={page==='academics'?'selected':''} onClick={()=>setPage('academics')}><GraduationCap size={16}/> Academics</button><button className={page==='sections'?'selected':''} onClick={()=>setPage('sections')}><GraduationCap size={16}/> Sections</button><button className={page==='students'?'selected':''} onClick={()=>setPage('students')}><Users size={16}/> Students</button><button className={page==='links'?'selected':''} onClick={()=>setPage('links')}><UserRound size={16}/> Family links</button>{(role==='school_admin'||role==='principal')&&<button className={page==='users'?'selected':''} onClick={()=>setPage('users')}><Users size={16}/> Users & Roles</button>}<button className={page==='attendance'?'selected':''} onClick={()=>setPage('attendance')}><CalendarCheck size={16}/> Attendance</button><button className={page==='timetable'?'selected':''} onClick={()=>setPage('timetable')}><GraduationCap size={16}/> Timetable</button><button className={page==='exams'?'selected':''} onClick={()=>setPage('exams')}><ClipboardList size={16}/> Exams</button></>}
 {!hrOnly&&!librarianOnly&&!transportOnly&&<button className={page==='finance'?'selected':''} onClick={()=>setPage('finance')}><WalletCards size={16}/> Finance</button>}{hrOnly&&<><button className={page==='staff'?'selected':''} onClick={()=>setPage('staff')}><UserRound size={16}/> Staff directory</button><button className={page==='payroll'?'selected':''} onClick={()=>setPage('payroll')}><WalletCards size={16}/> Payroll</button><button className={page==='leave'?'selected':''} onClick={()=>setPage('leave')}><CalendarCheck size={16}/> Leave</button></>}{!financeOnly&&!hrOnly&&!transportOnly&&<button className={page==='library'?'selected':''} onClick={()=>setPage('library')}><BookOpen size={16}/> Library</button>}{!financeOnly&&!hrOnly&&!librarianOnly&&<><button className={page==='transport'?'selected':''} onClick={()=>setPage('transport')}><Truck size={16}/> Transport</button><button className={page==='transportAssignments'?'selected':''} onClick={()=>setPage('transportAssignments')}><Users size={16}/> Student assignments</button></>}
 {!financeOnly&&!hrOnly&&!librarianOnly&&!transportOnly&&<><button className={page==='reports'?'selected':''} onClick={()=>setPage('reports')}><ClipboardList size={16}/> Reports</button><button className={page==='leave'?'selected':''} onClick={()=>setPage('leave')}><CalendarCheck size={16}/> Leave approvals</button></>}<button className={page==='announcements'?'selected':''} onClick={()=>setPage('announcements')}><Bell size={16}/> Notices</button></div><button className="secondary-button school-nav-logout" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></nav><div className="workspace-topbar"><div><span className="workspace-topbar-title">School workspace</span><span className="workspace-topbar-subtitle">{role.replace('_',' ')}</span></div><div className="workspace-topbar-user"><span>{fullName}</span><span className="workspace-avatar">{fullName.slice(0,1).toUpperCase()}</span></div></div>
 {page==='users'?<main className="admissions-shell"><UserDirectory schoolId={schoolId} actorRole={role} superAdmin={false}/></main>:page==='reports'?<><ReportsWorkspace schoolId={schoolId} fullName={fullName}/><ReportCardWorkspace fullName={fullName}/></>:page==='announcements'?<AnnouncementsWorkspace schoolId={schoolId} fullName={fullName} role={role}/>:page==='payroll'?<PayrollWorkspace schoolId={schoolId} fullName={fullName}/>:page==='exams'?<ExaminationWorkspace schoolId={schoolId} fullName={fullName}/>:page==='links'?<StudentLinkWorkspace schoolId={schoolId} fullName={fullName}/>:page==='transportAssignments'?<TransportAssignmentsWorkspace schoolId={schoolId} fullName={fullName}/>:page==='leave'?<LeaveManagementWorkspace schoolId={schoolId} fullName={fullName}/>:page==='transport'?<TransportWorkspace schoolId={schoolId} fullName={fullName}/>:page==='library'?<LibraryWorkspace schoolId={schoolId} fullName={fullName}/>:page==='staff'?<StaffWorkspace schoolId={schoolId} fullName={fullName}/>:page==='finance'?<FinanceWorkspace schoolId={schoolId} fullName={fullName}/>:page==='admissions'?<AdmissionsWorkspace schoolId={schoolId} role={role as 'school_admin'|'principal'} fullName={fullName}/>:page==='academics'?<AcademicWorkspace schoolId={schoolId} fullName={fullName}/>:page==='sections'?<SectionWorkspace schoolId={schoolId} fullName={fullName}/>:page==='students'?<StudentWorkspace schoolId={schoolId} fullName={fullName}/>:page==='attendance'?<AttendanceWorkspace schoolId={schoolId} fullName={fullName}/>:<TimetableWorkspace schoolId={schoolId} fullName={fullName}/>}
 </>
}
