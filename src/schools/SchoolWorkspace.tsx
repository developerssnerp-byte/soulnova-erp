import { useState } from 'react'
import { BookOpen, GraduationCap, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AdmissionsWorkspace from '../admissions/AdmissionsWorkspace'
import AcademicWorkspace from '../academics/AcademicWorkspace'
type Props={schoolId:string;role:'school_admin'|'principal';fullName:string}
export default function SchoolWorkspace({schoolId,role,fullName}:Props){
 const [page,setPage]=useState<'admissions'|'academics'>('admissions')
 return <><nav className="school-workspace-nav"><div className="school-nav-brand"><span className="school-nav-mark">SN</span><strong>SoulNova</strong><small>{role.replace('_',' ')}</small></div><div className="school-nav-links"><button className={page==='admissions'?'selected':''} onClick={()=>setPage('admissions')}><BookOpen size={16}/> Admissions</button><button className={page==='academics'?'selected':''} onClick={()=>setPage('academics')}><GraduationCap size={16}/> Academics</button></div><button className="secondary-button school-nav-logout" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></nav>{page==='admissions'?<AdmissionsWorkspace schoolId={schoolId} role={role} fullName={fullName}/>:<AcademicWorkspace schoolId={schoolId} fullName={fullName}/>}</>
}
