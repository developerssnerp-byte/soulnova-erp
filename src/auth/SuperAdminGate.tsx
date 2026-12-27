import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

type Props = { children: ReactNode }
type AccessState = 'checking' | 'allowed' | 'denied'

export default function SuperAdminGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null)
  const [access, setAccess] = useState<AccessState>('checking')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) return
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSession(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) setSession(nextSession)
    })
    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let mounted = true
    if (!session) {
      setAccess('denied')
      return
    }
    setAccess('checking')
    supabase.from('profiles').select('role, account_status').eq('id', session.user.id).maybeSingle()
      .then(({ data, error: profileError }) => {
        if (!mounted) return
        setAccess(!profileError && data?.role === 'super_admin' && data?.account_status === 'active' ? 'allowed' : 'denied')
        if (profileError) setError(profileError.message)
      })
    return () => { mounted = false }
  }, [session])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (signInError) setError(signInError.message)
  }

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    setAccess('denied')
    setPassword('')
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <div className="auth-symbol"><LockKeyhole size={24}/></div>
          <p className="auth-eyebrow">SOULNOVA PLATFORM SECURITY</p>
          <h1>Connect your Supabase project</h1>
          <p className="auth-description">Add your project URL and publishable key to the local environment before signing in.</p>
          <div className="auth-instructions">
            <code>VITE_SUPABASE_URL</code>
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>
          </div>
          <p className="auth-footnote">Use the publishable key in the browser. Never put the service-role key in frontend environment variables.</p>
        </section>
      </main>
    )
  }

  if (access === 'allowed') return <>{children}</>

  if (access === 'checking') {
    return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Verifying access</h1><p className="auth-description">Checking your SoulNova administrator permissions…</p></section></main>
  }

  if (session) {
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <div className="auth-symbol"><ShieldCheck size={24}/></div>
          <p className="auth-eyebrow">SOULNOVA PLATFORM SECURITY</p>
          <h1>Super Admin access required</h1>
          <p className="auth-description">This account is signed in but does not have an active Super Admin profile. School-level accounts cannot open the platform workspace.</p>
          {error && <p className="auth-error">{error}</p>}
          <button className="auth-submit" onClick={signOut}>Sign out</button>
        </section>
      </main>
    )
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-symbol"><ShieldCheck size={24}/></div>
        <p className="auth-eyebrow">SOULNOVA PLATFORM SECURITY</p>
        <h1>Super Admin sign in</h1>
        <p className="auth-description">Sign in with your authorized platform administrator account.</p>
        <form onSubmit={signIn} className="auth-form">
          <label>Email address<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
          {error && <p className="auth-error">{error}</p>}
          <button className="auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</button>
        </form>
        <p className="auth-footnote">Access is granted only to an active Super Admin profile provisioned in SoulNova.</p>
      </section>
    </main>
  )
}
