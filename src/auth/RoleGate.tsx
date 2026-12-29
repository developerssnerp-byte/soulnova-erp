import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ShieldCheck, School, GraduationCap, Wallet, UserRound, BookOpen,
  Users, Bus, LockKeyhole, ArrowRight, ChevronLeft,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import SchoolWorkspace from '../schools/SchoolWorkspace'
import App from '../App'
import TeacherWorkspace from '../teachers/TeacherWorkspace'
import StudentParentPortal from '../portals/StudentParentPortal'
import PasswordRecovery from './PasswordRecovery'
import FirstLoginSetup from './FirstLoginSetup'
import { SOULNOVA_ROLES } from './access-control'

type Profile = { role: string; account_status: string; school_id: string | null; full_name: string | null }
const workspaces = [
  { role: 'super_admin', label: 'Super Admin', description: 'Platform control and all school operations', icon: ShieldCheck, section: 'Overview' },
  { role: 'school_admin', label: 'School Admin', description: 'School profile, users and daily operations', icon: School, section: 'Schools' },
  { role: 'principal', label: 'Principal', description: 'Academic oversight and school performance', icon: GraduationCap, section: 'Academics' },
  { role: 'accountant', label: 'Accountant', description: 'Finance, fees and financial records', icon: Wallet, section: 'Finance' },
  { role: 'hr_manager', label: 'HR Manager', description: 'Staff, leave and HR operations', icon: UserRound, section: 'HR & Payroll' },
  { role: 'teacher', label: 'Teacher', description: 'Classes, homework and student learning', icon: BookOpen, section: 'Academics' },
  { role: 'student', label: 'Student', description: 'Learning, timetable and results', icon: GraduationCap, section: 'Reports' },
  { role: 'parent', label: 'Parent', description: 'Children, notices and teacher communication', icon: Users, section: 'Communication' },
  { role: 'librarian', label: 'Librarian', description: 'Books, circulation and library records', icon: BookOpen, section: 'Library' },
  { role: 'transport_manager', label: 'Transport Manager', description: 'Routes, vehicles and student transport', icon: Bus, section: 'Transport' },
] as const

export default function RoleGate() {
  const [session,setSession]=useState<Session|null>(null)
  const [profile,setProfile]=useState<Profile|null>(null)
  const [checking,setChecking]=useState(true)
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [selectedWorkspace,setSelectedWorkspace]=useState('super_admin')
  const [showLogin,setShowLogin]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [passwordMode,setPasswordMode]=useState<'request'|'update'|null>(null)

  useEffect(()=>{
    if(!supabase){setChecking(false);return}
    let mounted=true
    supabase.auth.getSession().then(({data})=>{if(mounted)setSession(data.session)})
    const {data:listener}=supabase.auth.onAuthStateChange((event,next)=>{if(mounted){setSession(next);if(event==='PASSWORD_RECOVERY')setPasswordMode('update')}})
    if(new URLSearchParams(window.location.search).get('password')==='update')setPasswordMode('update')
    return ()=>{mounted=false;listener.subscription.unsubscribe()}
  },[])

  useEffect(()=>{
    if(!supabase)return
    let mounted=true
    if(!session){setProfile(null);setChecking(false);return}
    const client=supabase
    const currentSession=session
    setChecking(true)
    setError('')
    async function loadProfile(){
      const {data,error:profileError}=await client
        .from('profiles')
        .select('role, account_status, school_id, full_name')
        .eq('id',currentSession.user.id)
        .maybeSingle()
      if(!mounted)return
      if(profileError){
        setProfile(null)
        setError('We could not verify your SoulNova role. Please try again.')
        setChecking(false)
        return
      }
      if(!data||!(SOULNOVA_ROLES as readonly string[]).includes(data.role)){
        setProfile(null)
        setError('This account is not assigned to one of the 10 SoulNova RBAC workspaces.')
        setChecking(false)
        return
      }
      setProfile(data as Profile)
      if(data.role!=='super_admin')setSelectedWorkspace(data.role)
      setChecking(false)
    }
    void loadProfile()
    return ()=>{mounted=false}
  },[session])

  async function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase)return
    setBusy(true);setError('')
    const {error:signInError}=await supabase.auth.signInWithPassword({email:email.trim().toLowerCase(),password})
    setBusy(false);if(signInError)setError(signInError.message)
  }

  if(!isSupabaseConfigured||!supabase)return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><LockKeyhole size={24}/></div><p className="auth-eyebrow">SOULNOVA SECURITY</p><h1>Connect your Supabase project</h1><p className="auth-description">Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to sign in.</p></section></main>
  if(checking)return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Verifying access</h1><p className="auth-description">Checking your active role and school assignment…</p></section></main>
  if(passwordMode==='update')return <PasswordRecovery mode="update" />
  if(passwordMode==='request'&&!session)return <PasswordRecovery mode="request" onBack={()=>setPasswordMode(null)} />
  if(!session)return (
    <main className="auth-screen auth-workspace-screen">
      <section className="auth-workspace-shell">
        <header className="auth-workspace-header">
          <img className="auth-brand-logo" src="/soulnova-logo.png" alt="SoulNova — Smart. Fast. Unstoppable." />
          <div><div className="auth-brand-name">SoulNova</div><div className="auth-brand-tagline">SMART. FAST. UNSTOPPABLE.</div></div>
          <span className="auth-secure-label"><LockKeyhole size={13}/> SECURE ACCESS</span>
        </header>
        {!showLogin ? <>
          <div className="auth-workspace-intro">
            <p className="auth-eyebrow">ONE PLATFORM · TEN WORKSPACES</p>
            <h1>Choose your workspace</h1>
            <p>Select your role to continue to its secure sign-in.</p>
          </div>
          <div className="auth-workspace-grid auth-workspace-directory" aria-label="SoulNova workspaces">
            {workspaces.map((item,index)=>{
              const Icon=item.icon
              return <button type="button" key={item.role} className="auth-workspace-option auth-workspace-directory-card" onClick={()=>{setSelectedWorkspace(item.role);setError('');setShowLogin(true)}}>
                <span className="auth-workspace-card-top"><span>{String(index+1).padStart(2,'0')}</span><span className="auth-workspace-option-icon"><Icon size={21}/></span></span>
                <strong className="auth-workspace-card-title">{item.label}</strong>
                <small className="auth-workspace-card-description">{item.description}</small>
                <span className="auth-workspace-card-action">View in workspace <ArrowRight size={17}/></span>
              </button>
            })}
          </div>
          <p className="auth-workspace-note auth-directory-note">Choose a workspace to continue. Access is always checked against your authorized account.</p>
        </> : <>
          <div className="auth-login-heading">
            <button type="button" className="auth-back-button" onClick={()=>{setShowLogin(false);setPassword('');setError('')}}><ChevronLeft size={17}/> All workspaces</button>
            <p className="auth-eyebrow">SECURE WORKSPACE ACCESS</p>
            <h1>{workspaces.find(w=>w.role===selectedWorkspace)?.label} login</h1>
            <p>Sign in with the account assigned to this workspace.</p>
          </div>
          <form onSubmit={signIn} className="auth-form auth-workspace-form">
            <div className="auth-selected-label">Workspace: <strong>{workspaces.find(w=>w.role===selectedWorkspace)?.label}</strong></div>
            <label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
            <button type="button" className="auth-text-button auth-forgot" onClick={()=>{setPasswordMode('request');setError('')}}>Forgot password?</button>
            {error&&<p className="auth-error">{error}</p>}
            <button className="auth-submit" disabled={busy}>{busy?'Signing in…': 'Sign in securely'} <ArrowRight size={17}/></button>
            <p className="auth-workspace-note">Workspace selection does not grant permissions. Your account role and school access are verified after sign-in. Only an active Super Admin can access all workspaces.</p>
          </form>
        </>}
      </section>
    </main>
  )
  if(profile?.account_status==='invitation_pending')return <FirstLoginSetup onComplete={()=>{window.location.reload()}} />
    if(!profile||profile.account_status!=='active')return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Account access unavailable</h1><p className="auth-description">{error||'Your profile is missing, inactive, or not provisioned.'}</p><button className="auth-submit" onClick={()=>void supabase?.auth.signOut()}>Sign out</button></section></main>
  if(profile.role!=='super_admin'&&profile.role!==selectedWorkspace){
    const assigned=workspaces.find(w=>w.role===profile.role)?.label??profile.role
    const requested=workspaces.find(w=>w.role===selectedWorkspace)?.label??selectedWorkspace
    return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Different workspace selected</h1><p className="auth-description">This account is assigned to <strong>{assigned}</strong>, not {requested}. Sign out and choose the workspace assigned to your account.</p><button className="auth-submit" onClick={async()=>{await supabase?.auth.signOut();setShowLogin(false);setPassword('');setError('')}}>Sign out and choose workspace</button></section></main>
  }
  if(profile.role==='super_admin'){
    const destination=workspaces.find(w=>w.role===selectedWorkspace)?.section??'Overview'
    return <App fullName={profile.full_name||'Super Admin'} initialSection={destination}/>
  }
  if(profile.role==='teacher'&&profile.school_id)return <TeacherWorkspace schoolId={profile.school_id} fullName={profile.full_name||'Teacher'}/>
  if((profile.role==='student'||profile.role==='parent')&&profile.school_id)return <StudentParentPortal schoolId={profile.school_id} fullName={profile.full_name||'Student'} role={profile.role}/>
  if((profile.role==='school_admin'||profile.role==='principal'||profile.role==='accountant'||profile.role==='hr_manager'||profile.role==='librarian'||profile.role==='transport_manager')&&profile.school_id)return <SchoolWorkspace schoolId={profile.school_id} role={profile.role} fullName={profile.full_name||'School administrator'}/>
  return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Workspace not ready</h1><p className="auth-description">Your account is active, but its role-specific workspace is not yet available or its school assignment is missing.</p><button className="auth-submit" onClick={()=>void supabase?.auth.signOut()}>Sign out</button></section></main>
}
