import { useState } from 'react'
import type { FormEvent } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function FirstLoginSetup({onComplete}:{onComplete:()=>void}) {
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!supabase)return
    setError('')
    if(password.length<12){setError('Use at least 12 characters.');return}
    if(password!==confirm){setError('The passwords do not match.');return}
    setBusy(true)
    const {error:updateError}=await supabase.auth.updateUser({password})
    if(updateError){setBusy(false);setError(updateError.message);return}
    const {data,error:activationError}=await supabase.functions.invoke('activate-invited-user')
    setBusy(false)
    if(activationError||data?.error){setError(activationError?.message||data.error);return}
    onComplete()
  }
  return <main className="auth-screen"><section className="auth-card">
    <div className="auth-symbol"><LockKeyhole size={24}/></div>
    <p className="auth-eyebrow">WELCOME TO SOULNOVA</p><h1>Set your password</h1>
    <p className="auth-description">Your invitation is verified. Create a private password to activate your account.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>New password<input type="password" autoComplete="new-password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
      <label>Confirm password<input type="password" autoComplete="new-password" minLength={12} value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      {error&&<p className="auth-error" role="alert">{error}</p>}
      <button className="auth-submit" disabled={busy}>{busy?'Activating account…':'Set password and activate'}</button>
    </form>
    <p className="auth-footnote"><ShieldCheck size={13}/> Your password is stored securely by Supabase Auth.</p>
  </section></main>
}
