import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, LockKeyhole, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { mode: 'request' | 'update'; onBack?: () => void }

export default function PasswordRecovery({ mode, onBack }: Props) {
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')

  async function request(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!supabase)return
    setBusy(true);setError('');setMessage('')
    const {error:requestError}=await supabase.auth.resetPasswordForEmail(email.trim(),{
      redirectTo: window.location.origin + '/?password=update',
    })
    setBusy(false)
    if(requestError)setError(requestError.message)
    else setMessage('If an account exists for that email, a secure reset link has been sent. Check your inbox and spam folder.')
  }

  async function update(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!supabase)return
    setError('');setMessage('')
    if(password.length<12){setError('Use at least 12 characters for your new password.');return}
    if(password!==confirm){setError('The passwords do not match.');return}
    setBusy(true)
    const {error:updateError}=await supabase.auth.updateUser({password})
    setBusy(false)
    if(updateError)setError(updateError.message)
    else {
      setMessage('Your password has been updated successfully.')
      setPassword('');setConfirm('')
      window.history.replaceState({},document.title,window.location.pathname)
    }
  }

  return <main className="auth-screen"><section className="auth-card">
    <div className="auth-symbol"><LockKeyhole size={24}/></div>
    <p className="auth-eyebrow">SOULNOVA ACCOUNT SECURITY</p>
    <h1>{mode==='request'?'Reset your password':'Set a new password'}</h1>
    <p className="auth-description">{mode==='request'?'Enter your registered email and we will send a secure password reset link.':'Choose a strong password with at least 12 characters.'}</p>
    <form className="auth-form" onSubmit={mode==='request'?request:update}>
      {mode==='request' ? <label>Registered email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label> : <>
        <label>New password<input type="password" autoComplete="new-password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      </>}
      {error&&<p className="auth-error">{error}</p>}
      {message&&<p className="auth-success">{message}</p>}
      <button className="auth-submit" disabled={busy}>{busy?(mode==='request'?'Sending secure link…':'Updating password…'):(mode==='request'?'Send reset link':'Update password')}</button>
    </form>
    {onBack&&<button type="button" className="auth-text-button" onClick={onBack}><ArrowLeft size={14}/> Back to sign in</button>}
    <p className="auth-footnote"><ShieldCheck size={13}/> SoulNova never displays or shares your existing password.</p>
  </section></main>
}
