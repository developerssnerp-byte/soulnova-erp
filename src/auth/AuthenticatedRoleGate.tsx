import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LockKeyhole, ShieldCheck, LogOut } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { SOULNOVA_ROLES, type SoulNovaRole } from './access-control'
import SchoolWorkspace from '../dashboard/SchoolWorkspace'

type Profile = { role: SoulNovaRole; account_status: string; school_id: string | null; full_name: string }
type Props = { children: ReactNode }
const roleNames: Record<SoulNovaRole,string> = {super_admin:'Super Admin',school_admin:'School Admin',principal:'Principal',accountant:'Accountant',hr_manager:'HR Manager',teacher:'Teacher',student:'Student',parent:'Parent',librarian:'Librarian',transport_manager:'Transport Manager'}

export default function AuthenticatedRoleGate({children}:Props){
 const [session,setSession]=useState<Session|null>(null)
 const [profile,setProfile]=useState<Profile|null>(null)
 const [checking,setChecking]=useState(true)
 const [email,setEmail]=useState('')
 const [password,setPassword]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 useEffect(()=>{
  if(!supabase){setChecking(false);return}
  let alive=true
  supabase.auth.getSession().then(({data})=>{if(alive)setSession(data.session)})
  const {data:listener}=supabase.auth.onAuthStateChange((_event,next)=>{if(alive){setSession(next);setProfile(null);setChecking(Boolean(next));setError('')}})
  return()=>{alive=false;listener.subscription.unsubscribe()}
 },[])
 useEffect(()=>{
  if(!supabase||!session){setProfile(null);setChecking(false);return}
  let alive=true;setChecking(true)
  supabase.from('profiles').select('role, account_status, school_id, full_name').eq('id',session.user.id).maybeSingle()
   .then(({data,error:queryError})=>{
    if(!alive)return
    if(queryError){setError(queryError.message);setProfile(null)}
    else if(data&&SOULNOVA_ROLES.includes(data.role as SoulNovaRole)&&data.account_status==='active'&&(data.role==='super_admin'||Boolean(data.school_id))){
      setProfile(data as Profile);setError('')
    }else{setProfile(null);setError('This account is not active or does not have a valid SoulNova role and school assignment.')}
    setChecking(false)
   })
  return()=>{alive=false}
 },[session])
 async function signIn(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!supabase)return
  setBusy(true);setError('')
  const {error:signInError}=await supabase.auth.signInWithPassword({email:email.trim(),password})
  if(signInError)setError(signInError.message)
  setBusy(false)
 }
 async function signOut(){await supabase?.auth.signOut();setSession(null);setProfile(null);setPassword('')}
 if(!isSupabaseConfigured||!supabase)return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><LockKeyhole size={24}/></div><p className="auth-eyebrow">SOULNOVA SECURITY</p><h1>Connect Supabase</h1><p className="auth-description">Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Never expose a service-role key in the browser.</p></section></main>
 if(checking)return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Verifying your account</h1><p className="auth-description">Checking your active role and school assignment…</p></section></main>
 if(!session)return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><p className="auth-eyebrow">SOULNOVA SCHOOL ECOSYSTEM</p><h1>Secure sign in</h1><p className="auth-description">Sign in with your authorized SoulNova account.</p><form onSubmit={signIn} className="auth-form"><label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy?'Signing in…':'Sign in securely'}</button></form><p className="auth-footnote">Your access is determined by your active SoulNova profile and database policies.</p></section></main>
 if(!profile)return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><LockKeyhole size={24}/></div><p className="auth-eyebrow">SOULNOVA ACCOUNT ACCESS</p><h1>Access unavailable</h1><p className="auth-description">{error||'Your account does not have active SoulNova access.'}</p><button className="auth-submit" onClick={()=>void signOut()}><LogOut size={16}/> Sign out</button></section></main>
 if(profile.role==='super_admin')return <>{children}</>
 if((profile.role==='school_admin'||profile.role==='principal')&&profile.school_id)return <SchoolWorkspace schoolId={profile.school_id} fullName={profile.full_name} role={profile.role} onSignOut={()=>void signOut()}/>
 return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><ShieldCheck size={24}/></div><p className="auth-eyebrow">SOULNOVA SCHOOL WORKSPACE</p><h1>Welcome, {profile.full_name}</h1><p className="auth-description">Your account is verified as <strong>{roleNames[profile.role]}</strong>. Your role-specific workspace is queued for implementation after its module screens and school-scoped policies are validated.</p><div className="auth-instructions"><code>Role: {roleNames[profile.role]}</code><code>School: {profile.school_id?.slice(0,8)}</code><code>Status: Active</code></div><button className="auth-submit" onClick={()=>void signOut()}><LogOut size={16}/> Sign out</button></section></main>
}
