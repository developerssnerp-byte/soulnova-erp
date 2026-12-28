import { useState, type FormEvent } from 'react'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

const accounts = [
  { role: 'school_admin', label: 'School Admin', email: 'schooladmin@soulnova.test' },
  { role: 'principal', label: 'Principal', email: 'principal@soulnova.test' },
  { role: 'accountant', label: 'Accountant', email: 'accountant@soulnova.test' },
  { role: 'hr_manager', label: 'HR Manager', email: 'hr@soulnova.test' },
  { role: 'teacher', label: 'Teacher', email: 'teacher@soulnova.test' },
  { role: 'student', label: 'Student', email: 'student@soulnova.test' },
  { role: 'parent', label: 'Parent', email: 'parent@soulnova.test' },
  { role: 'librarian', label: 'Librarian', email: 'librarian@soulnova.test' },
  { role: 'transport_manager', label: 'Transport Manager', email: 'transport@soulnova.test' },
]

type Props = { onComplete: () => void; onCancel: () => void }

export default function SuperAdminDemoAccess({ onComplete, onCancel }: Props) {
  const [passwords, setPasswords] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [results, setResults] = useState<Array<{ email: string; role: string; status: string }> | null>(null)

  async function createAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return setError('Supabase is not configured.')
    setBusy(true)
    setError('')
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('superadmin-demo-access', {
        body: { passwords },
      })
      if (invokeError) {
        const detail = invokeError.message || 'The browser could not reach the function.'
        setError(detail.includes('Failed to send a request') || detail.includes('fetch')
          ? 'Could not reach the account setup service. Check your connection, confirm this app is using the SoulNova Supabase project, then refresh and retry. If it continues, the deployed function CORS settings need attention.'
          : detail)
        return
      }
      if (data?.error) {
        setError(data.error)
        return
      }
      setResults(data?.results ?? [])
      if (data?.success) {
        setPasswords({})
        onComplete()
      } else {
        setError('Some accounts need attention. Review the status list below.')
      }
    } catch (cause) {
      setError(cause instanceof Error
        ? `Account setup request failed: ${cause.message}. Check your connection and retry.`
        : 'Account setup request failed before the server responded. Check your connection and retry.')
    } finally {
      setBusy(false)
    }
    setResults(data?.results ?? [])
    if (data?.success) {
      setPasswords({})
      onComplete()
    } else {
      setError('Some accounts need attention. Review the status list below.')
    }
  }

  return (
    <form className="panel directory-panel" onSubmit={createAccess}>
      <div className="panel-heading">
        <div>
          <h2><ShieldCheck size={18} /> Set up all nine role accounts</h2>
          <p>Creates or updates the nine demo logins for Asterion Valley School. The existing Super Admin account and password are not changed.</p>
        </div>
      </div>
      <div className="directory-note">
        Enter the passwords supplied for each role. They are sent only to the protected server function and are not stored in this form or written to audit logs.
      </div>
      <div className="directory-toolbar" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
        {accounts.map((account) => (
          <label key={account.role} className="table-search" style={{ display: 'grid', gap: 6, alignItems: 'stretch' }}>
            <span><strong>{account.label}</strong><small style={{ display: 'block' }}>{account.email}</small></span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={passwords[account.role] ?? ''}
              onChange={(event) => setPasswords((current) => ({ ...current, [account.role]: event.target.value }))}
              placeholder="Enter supplied password"
            />
          </label>
        ))}
      </div>
      {error && <div className="empty-state" role="alert">{error}</div>}
      {results && (
        <div className="empty-state" role="status">
          {results.map((item) => <div key={item.email}>{item.email} — {item.status}</div>)}
        </div>
      )}
      <div className="admissions-actions">
        <button className="primary-button" type="submit" disabled={busy}>
          <KeyRound size={15} /> {busy ? 'Setting up accounts…' : 'Create / activate all nine accounts'}
        </button>
        <button className="secondary-button" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}
