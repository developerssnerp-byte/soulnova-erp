import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowRight, BookOpen, Bus, BriefcaseBusiness, Eye, EyeOff,
  GraduationCap, KeyRound, LockKeyhole, LogOut, ShieldCheck,
  UserRound, Users, Wallet, School, ChevronRight
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { SOULNOVA_ROLES, type SoulNovaRole } from './access-control'

type Role = SoulNovaRole
type Profile = { role: Role; account_status: string; school_id: string | null; full_name: string }
type Props = { children: ReactNode }

const workspaces: { role: Role; title: string; short: string; description: string; Icon: typeof GraduationCap }[] = [
  { role: 'super_admin', title: 'Super Admin', short: 'Platform control', description: 'Schools, platform security and system operations.', Icon: ShieldCheck },
  { role: 'school_admin', title: 'School Admin', short: 'School operations', description: 'People, school settings and daily operations.', Icon: School },
  { role: 'principal', title: 'Principal', short: 'Leadership', description: 'Academic oversight and school performance.', Icon: GraduationCap },
  { role: 'teacher', title: 'Teacher', short: 'Teaching', description: 'Classes, attendance, homework and assessments.', Icon: BookOpen },
  { role: 'student', title: 'Student', short: 'Learning', description: 'Timetable, learning and student records.', Icon: UserRound },
  { role: 'parent', title: 'Parent', short: 'Family portal', description: 'Children’s progress and school communication.', Icon: Users },
  { role: 'accountant', title: 'Accountant', short: 'Finance', description: 'Accounts, receipts and finance reports.', Icon: Wallet },
  { role: 'transport_manager', title: 'Transport Manager', short: 'Transport', description: 'Routes, vehicles and student assignments.', Icon: Bus },
  { role: 'librarian', title: 'Librarian', short: 'Library', description: 'Library catalogue and circulation.', Icon: BookOpen },
  { role: 'hr_manager', title: 'HR Manager', short: 'People & HR', description: 'Staff records, leave and HR workflows.', Icon: BriefcaseBusiness },
]

const portalInfo: Record<Exclude<Role, 'super_admin'>, { title: string; description: string; Icon: typeof GraduationCap }> = {
  school_admin: { title: 'School Admin workspace', description: 'School operations, staff, students and settings.', Icon: ShieldCheck },
  principal: { title: 'Principal workspace', description: 'School leadership and academic oversight.', Icon: GraduationCap },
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
  const [showPassword, setShowPassword] = useState(false)
  const [selectedRole, setSelectedRole] = useState<Role>('super_admin')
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
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin })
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
    else { setRecoveryMode(false); setNewPassword(''); setNotice('Your password has been updated. You can continue to your workspace.') }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setProfile(null); setPassword(''); setError(''); setNotice('')
  }

  if (!isSupabaseConfigured || !supabase) return (
    <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><LockKeyhole size={24}/></div><p className="auth-eyebrow">SOULNOVA SECURE ACCESS</p><h1>Connect SoulNova</h1><p className="auth-description">Configure the Supabase public URL and publishable key in the deployment environment to enable secure sign in.</p></section></main>
  )

  if (checking) return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-symbol"><ShieldCheck size={24}/></div><h1>Verifying your account</h1><p className="auth-description">Checking your registered email and assigned SoulNova workspace…</p></section></main>

  if (recoveryMode) return (
    <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><KeyRound size={24}/></div><p className="auth-eyebrow">ACCOUNT RECOVERY</p><h1>Set a new password</h1><form className="auth-form" onSubmit={saveNewPassword}><label>New password<input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} required /></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></form></section></main>
  )

  if (session && profile?.account_status === 'active' && profile.role === 'super_admin') return <>{children}</>

  if (session && profile?.account_status === 'active' && profile.role !== 'super_admin') {
    const portal = portalInfo[profile.role]
    const Icon = portal.Icon
    const selected = workspaces.find(item => item.role === selectedRole)
    const roleMismatch = selectedRole !== profile.role
    return <main className="auth-screen"><section className="auth-card"><div className="auth-symbol"><Icon size={24}/></div><p className="auth-eyebrow">SOULNOVA WORKSPACE</p><h1>{portal.title}</h1><p className="auth-description">Welcome, {profile.full_name}. Your verified account is signed in as <strong>{profile.role.replace('_', ' ')}</strong>.</p><p className="auth-footnote">{portal.description}</p>{roleMismatch && <p className="auth-footnote">You selected {selected?.title}, but this account is assigned to {portal.title}. Your assigned role is used for security.</p>}<div className="auth-instructions"><span>{session.user.email}</span><span>School account verified</span></div><p className="auth-description">Your role has been verified. The dedicated workspace modules will appear here as their portal screens are connected.</p><button className="auth-submit" onClick={() => void signOut()}>Sign out <LogOut size={16}/></button></section></main>
  }

  return (
    <main className="auth-landing">
      <header className="landing-header"><div className="landing-brand"><img className="landing-logo" src="/brand/soulnova-official.webp" alt="SoulNova — Smart. Fast. Unstoppable" /></div><span className="landing-secure"><LockKeyhole size={14}/> Secure role-based access</span></header>
      <section className="landing-intro"><p className="auth-eyebrow">ONE CONNECTED SCHOOL ECOSYSTEM</p><h1>Welcome to <span>SoulNova</span></h1><p>Select the workspace you need, then sign in with your registered account. Your assigned permissions are verified securely after sign-in.</p></section>
      <section className="workspace-section"><div className="workspace-section-heading"><div><h2>Choose your workspace</h2><p>10 dedicated workspaces. One secure sign-in.</p></div><span className="workspace-count">10 WORKSPACES</span></div><div className="workspace-grid">{workspaces.map(({role,title,short,description,Icon}) => <button type="button" key={role} className={`workspace-card ${selectedRole === role ? 'selected' : ''}`} aria-pressed={selectedRole === role} onClick={() => { setSelectedRole(role); setError(''); setNotice('') }}><span className="workspace-card-icon"><Icon size={19}/></span><span className="workspace-card-copy"><strong>{title}</strong><small>{short}</small><em>{description}</em></span><ChevronRight className="workspace-chevron" size={16}/></button>)}</div></section>
      <section className="landing-login"><div className="login-heading"><div><p className="auth-eyebrow">SECURE SIGN IN</p><h2>Sign in to SoulNova</h2><p>Selected workspace: <strong>{workspaces.find(item => item.role === selectedRole)?.title}</strong></p></div><div className="login-lock"><ShieldCheck size={21}/></div></div>
        <form onSubmit={signIn} className="auth-form"><label>Email address<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@school.com" required /></label><label>Password<span className="password-control"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label><div className="login-options"><span><LockKeyhole size={13}/> Your role is verified after sign-in</span><button type="button" className="forgot-button" onClick={() => void forgotPassword()} disabled={busy}>Forgot password?</button></div>{error && <p className="auth-error" role="alert">{error}</p>}{notice && <p className="auth-footnote" role="status">{notice}</p>}<button className="auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'} <ArrowRight size={16}/></button></form>
        <p className="auth-footnote">Workspace selection does not grant access or change permissions. SoulNova opens the role and school assigned to your verified account.</p>
      </section>
      <footer className="landing-footer"><span>© 2026 SoulNova Technologies</span><span><span className="landing-live-dot"/> Protected by secure authentication</span></footer>
    </main>
  )
}
