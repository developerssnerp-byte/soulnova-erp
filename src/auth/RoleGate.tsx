import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import SchoolWorkspace from '../schools/SchoolWorkspace'
import App from '../App'
import TeacherWorkspace from '../teachers/TeacherWorkspace'
import StudentParentPortal from '../portals/StudentParentPortal'

type Profile = { role: string; account_status: string; school_id: string | null; full_name: string | null }
export default function RoleGate() {
  const [session,setSession]=useState<Session|null>(null)
  const [profile,setProfile]=useState<Profile|null>(null)
  const [checking,setChecking]=useState(true)
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')

  useEffect(()=>{
    if(!supabase){setChecking(false);return}
    let mounted=true
    supabase.auth.getSession().then(({data})=>{if(mounted)setSession(data.session)})
    const {data:listener}=supabase.auth.onAuthStateChange((_event,next)=>{if(mounted)setSession(next)})
    return ()=>{mounted=false;listener.subscription.unsubscribe()}
  },[])

  useEffect(()=>{
    if(!supabase)return
    let mounted=true
    if(!session){setProfile(null);setChecking(false);return}
    setChecking(true)
    supabase.from('profiles').select('role, account_status, school_id, full_name').eq('id',session.user.id).maybeSingle()
      .then(({data,error:profileError})=>{
        if(!mounted)return
        if(profileError)setError(profileError.message)
        setProfile(data as Profile|null)
        setChecking(false)
      })
    return ()=>{mounted=false}
  },[session])

  async function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase)return
    setBusy(true);setError('')
    const {error:signInError}=await supabase.auth.signInWithPassword({email:email.trim(),password})
    setBusy(false);if(signInError)setError(signInError.message)
  }

  if(!isSupabaseConfigured||!supabase)return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><LockKeyhole size={24}/></div><p className="auth-eyebrow">SOULNOVA SECURITY</p><h1>Connect your Supabase project</h1><p className="auth-description">Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to sign in.</p></section></main>
  if(checking)return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Verifying access</h1><p className="auth-description">Checking your active role and school assignment…</p></section></main>
  if(!session)return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><p className="auth-eyebrow">SOULNOVA SECURE ACCESS</p><h1>Sign in to SoulNova</h1><p className="auth-description">Use your authorized account to open your role-specific workspace.</p><form onSubmit={signIn} className="auth-form"><label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="auth-error">{error}</p>}<button className="auth-submit" disabled={busy}>{busy?'Signing in…':'Sign in securely'}</button></form></section></main>
  if(!profile||profile.account_status!=='active')return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Account access unavailable</h1><p className="auth-description">{error||'Your profile is missing, inactive, or not provisioned.'}</p><button className="auth-submit" onClick={()=>void supabase?.auth.signOut()}>Sign out</button></section></main>
  if(profile.role==='super_admin')return <App fullName={profile.full_name||'Super Admin'}/>
  if(profile.role==='teacher'&&profile.school_id)return <TeacherWorkspace schoolId={profile.school_id} fullName={profile.full_name||'Teacher'}/>
  if((profile.role==='student'||profile.role==='parent')&&profile.school_id)return <StudentParentPortal schoolId={profile.school_id} fullName={profile.full_name||'Student'} role={profile.role}/>
  if((profile.role==='school_admin'||profile.role==='principal'||profile.role==='accountant'||profile.role==='hr_manager'||profile.role==='librarian'||profile.role==='transport_manager')&&profile.school_id)return <SchoolWorkspace schoolId={profile.school_id} role={profile.role} fullName={profile.full_name||'School administrator'}/>
  return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Workspace not ready</h1><p className="auth-description">Your account is active, but its role-specific workspace is not yet available or its school assignment is missing.</p><button className="auth-submit" onClick={()=>void supabase?.auth.signOut()}>Sign out</button></section></main>
}
