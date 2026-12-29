import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowRight, BookOpen, Bus, GraduationCap, KeyRound, LockKeyhole, LogOut, ShieldCheck, UserRound, Users, Wallet, BriefcaseBusiness } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { SOULNOVA_ROLES, type SoulNovaRole } from './access-control'

type Role = SoulNovaRole
type Profile = { role: Role; account_status: string; school_id: string | null; full_name: string }
type Props = { children: ReactNode }

const portalInfo: Record<Exclude<Role, 'super_admin'>, { title: string; description: string; Icon: typeof GraduationCap }> = {
  school_admin: { title: 'School Admin workspace', description: 'School operations, staff, students and settings.', Icon: ShieldCheck },
  principal: { title: 'Principal / Vice Principal workspace', description: 'School leadership and academic oversight.', Icon: GraduationCap },
  accountant: { title: 'Accountant workspace', description: 'School finance, accounts and reporting.', Icon: Wallet },
  hr_manager: { title: 'HR Manager workspace', description: 'Staff records, leave and HR operations.', Icon: BriefcaseBusiness },
  teacher: { title: 'Teacher workspace', description: 'Your teaching and classroom workspace.', Icon: GraduationCap },
  student: { title: 'Student workspace', description: 'Your learning and student workspace.', Icon: UserRound },
  parent: { title: 'Parent workspace', description: 'Your child’s school updates and communication.', Icon: Users },
  librarian: { title: 'Librarian workspace', description: 'Library circulation and book management.', Icon: BookOpen },
  transport_manager: { title: 'Transport Manager workspace', description: 'Your school transport operations workspace.', Icon: Bus },
}

export default function UnifiedAuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [newPassword, setNewPassword] = useState('')

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true)
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    if (!session) {
      setProfile(null)
      setChecking(false)
      return
    }
    const client = supabase
    const currentSession = session
    setChecking(true)
    async function loadProfile() {
      const { data, error: profileError } = await client
        .from('profiles')
        .select('role, account_status, school_id, full_name')
        .eq('id', currentSession.user.id)
        .maybeSingle()
      if (!active) return
      if (profileError) {
        setError('We could not verify your SoulNova role. Please try again.')
        setProfile(null)
        setChecking(false)
        return
      }
      if (!data || !(SOULNOVA_ROLES as readonly string[]).includes(data.role)) {
        setProfile(null)
        setError('This account is not assigned to one of the 10 SoulNova RBAC workspaces.')
        setChecking(false)
        return
      }

      // Complete verified invitations before allowing the role workspace to render.
      if (data.account_status === 'invitation_pending') {
        const { error: activationError } = await client.functions.invoke('activate-invited-user')
        if (!active) return
        if (activationError) {
          setProfile(data as Profile)
          setError('Your invitation is not active yet. Open the latest SoulNova invitation link and verify your email.')
          setChecking(false)
          return
        }
        setProfile({ ...data, account_status: 'active' } as Profile)
        setError('')
        setChecking(false)
        return
      }

      setProfile(data as Profile)
      setError(data.account_status === 'active' ? '' : 'Your SoulNova account is not active. Contact your school administrator.')
      setChecking(false)
    }
    void loadProfile()
    return () => { active = false }
  }, [session])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (signInError) setError('Email or password is incorrect. Please try again.')
    setBusy(false)
  }

  async function forgotPassword() {
    if (!supabase) return
    if (!email.trim()) { setError('Enter your email address first, then select Forgot password.'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    })
    setBusy(false)
    if (resetError) setError('Password reset could not be started. Check the email address and try again.')
    else setNotice('If this email belongs to an active SoulNova account, a password reset link will be sent.')
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    if (newPassword.length < 8) { setError('Use a password with at least 8 characters.'); return }
    setBusy(true); setError('')
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
    setBusy(false)
    if (updateError) setError('Password could not be updated. Request a new reset link and try again.')
    else { setRecoveryMode(false); setNewPassword(''); setNotice('Your password has been updated. You can continue to your workspace.'); }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setProfile(null); setPassword(''); setError(''); setNotice('')
  }

  if (!isSupabaseConfigured || !supabase) return (
    <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><LockKeyhole size={24}/></div><p className="auth-eyebrow">SOULNOVA SECURE ACCESS</p><h1>Connect SoulNova</h1><p className="auth-description">Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable secure sign in.</p></section></main>
  )

  if (checking) return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Verifying your account</h1><p className="auth-description">Checking your registered email and assigned SoulNova workspace…</p></section></main>

  if (recoveryMode) return (
    <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><KeyRound size={24}/></div><p className="auth-eyebrow">ACCOUNT RECOVERY</p><h1>Set a new password</h1><form className="auth-form" onSubmit={saveNewPassword}><label>New password<input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} required /></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></form></section></main>
  )

  if (session && profile?.account_status === 'active' && profile.role === 'super_admin') return <>{children}</>

  if (session && profile?.account_status === 'active' && profile.role !== 'super_admin') {
    const portal = portalInfo[profile.role]
    const Icon = portal.Icon
    return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><Icon size={24}/></div><p className="auth-eyebrow">SOULNOVA WORKSPACE</p><h1>{portal.title}</h1><p className="auth-description">Welcome, {profile.full_name}. Your verified account is signed in as <strong>{profile.role.replace('_', ' ')}</strong>.</p><p className="auth-footnote">{portal.description}</p><div className="auth-instructions"><span>{session.user.email}</span><span>School account verified</span></div><p className="auth-description">Your role has been verified. The dedicated {profile.role.replace('_', ' ')} modules will appear here as their portal screens are connected.</p><button className="auth-submit" onClick={() => void signOut()}>Sign out <LogOut size={16}/></button></section></main>
  }

  return (
    <main className="auth-screen"><section className="auth-card">
      <div className="auth-symbol"><ShieldCheck size={24}/></div><p className="auth-eyebrow">WELCOME TO SOULNOVA</p><h1>Sign in to your workspace</h1><p className="auth-description">Use the email address and password registered by your school. SoulNova will open your assigned workspace automatically.</p>
      <form onSubmit={signIn} className="auth-form"><label>Email address<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@school.com" required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required /></label><button type="button" className="text-button" onClick={() => void forgotPassword()} disabled={busy}>Forgot password?</button>{error && <p className="auth-error" role="alert">{error}</p>}{notice && <p className="auth-footnote" role="status">{notice}</p>}<button className="auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={16}/></button></form>
      <p className="auth-footnote">One secure login for all 10 SoulNova workspaces. Access is determined by your verified, active SoulNova profile—not by choosing a role on this page.</p>
    </section></main>
  )
}
