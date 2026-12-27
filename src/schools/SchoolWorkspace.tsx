import { useState } from 'react'
import { BookOpen,GraduationCap,LogOut,Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AdmissionsWorkspace from '../admissions/AdmissionsWorkspace'
import AcademicWorkspace from '../academics/AcademicWorkspace'
import StudentWorkspace from '../students/StudentWorkspace'
import SectionWorkspace from '../academics/SectionWorkspace'
type Props={schoolId:string;role:'school_admin'|'principal';fullName:string}
export default function SchoolWorkspace({schoolId,role,fullName}:Props){
 const [page,setPage]=useState<'admissions'|'academics'|'sections'|'students'>('admissions')
 return <><nav className="school-workspace-nav"><div className="school-nav-brand"><span className="school-nav-mark">SN</span><strong>SoulNova</strong><small>{role.replace('_',' ')}</small></div><div className="school-nav-links"><button className={page==='admissions'?'selected':''} onClick={()=>setPage('admissions')}><BookOpen size={16}/> Admissions</button><button className={page==='academics'?'selected':''} onClick={()=>setPage('academics')}><GraduationCap size={16}/> Academics</button><button className={page==='sections'?'selected':''} onClick={()=>setPage('sections')}><GraduationCap size={16}/> Sections</button><button className={page==='students'?'selected':''} onClick={()=>setPage('students')}><Users size={16}/> Students</button></div><button className="secondary-button school-nav-logout" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></nav>{page==='admissions'?<AdmissionsWorkspace schoolId={schoolId} role={role} fullName={fullName}/>:page==='academics'?<AcademicWorkspace schoolId={schoolId} fullName={fullName}/>:page==='sections'?<SectionWorkspace schoolId={schoolId} fullName={fullName}/>:<StudentWorkspace schoolId={schoolId} fullName={fullName}/>}</>
}
