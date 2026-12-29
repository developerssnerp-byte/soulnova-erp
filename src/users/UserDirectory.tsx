import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Users, RefreshCw, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import UserProvisioningForm from './UserProvisioningForm'
import SuperAdminDemoAccess from './SuperAdminDemoAccess'

type Profile = {
  id: string
  full_name: string
  role: string
  account_status: string
  school_id: string | null
  phone: string | null
  created_at: string
}

const roleLabels: Record<string, string> = {
  super_admin: 'Super Admin',
  school_admin: 'School Admin',
  principal: 'Principal',
  accountant: 'Accountant',
  hr_manager: 'HR Manager',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent',
  librarian: 'Librarian',
  transport_manager: 'Transport Manager',
}

type Props = {
  schoolId?: string | null
  actorRole?: string
  superAdmin?: boolean
}

export default function UserDirectory({
  schoolId = null,
  actorRole = 'super_admin',
  superAdmin = true,
}: Props) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('all')
  const [showInvite, setShowInvite] = useState(false)
  const [showDemoSetup, setShowDemoSetup] = useState(false)
  const [notice, setNotice] = useState('')
  const [resetBusyId, setResetBusyId] = useState<string | null>(null)

  const loadProfiles = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    let request = supabase
      .from('profiles')
      .select('id, full_name, role, account_status, school_id, phone, created_at')
      .order('created_at', { ascending: false })
      .limit(500)
    if (schoolId) request = request.eq('school_id', schoolId)
    const { data, error: requestError } = await request
    if (requestError) {
      setError(requestError.message)
      setProfiles([])
    } else {
      setProfiles((data ?? []) as Profile[])
    }
    setLoading(false)
  }, [schoolId])

  useEffect(() => {
    void loadProfiles()
  }, [loadProfiles])

  const filtered = useMemo(
    () =>
      profiles.filter((profile) => {
        const term = query.trim().toLowerCase()
        const matches =
          !term ||
          profile.full_name.toLowerCase().includes(term) ||
          profile.id.toLowerCase().includes(term) ||
          (profile.phone ?? '').toLowerCase().includes(term)
        return (
          matches &&
          (role === 'all' || profile.role === role) &&
          (status === 'all' || profile.account_status === status)
        )
      }),
    [profiles, query, role, status],
  )

  async function sendReset(userId: string) {
    if (!supabase) return
    setResetBusyId(userId)
    setNotice('')
    setError('')
    const { data, error: invokeError } = await supabase.functions.invoke(
      'admin-password-reset',
      { body: { user_id: userId } },
    )
    setResetBusyId(null)
    if (invokeError || data?.error) {
      setError(invokeError?.message || data.error)
      return
    }
    setNotice(data?.message || 'Password reset email requested.')
  }

  const canManagePasswords =
    superAdmin || actorRole === 'school_admin' || actorRole === 'principal'
  const canInvite =
    superAdmin || actorRole === 'school_admin' || actorRole === 'principal'
  const activeCount = profiles.filter((profile) => profile.account_status === 'active').length
  const pendingCount = profiles.filter(
    (profile) => profile.account_status === 'invitation_pending',
  ).length

  return (
    <section className="directory-page">
      <div className="directory-heading">
        <div>
          <div className="eyebrow">
            <span className="live-dot" /> PLATFORM ACCESS
          </div>
          <h1>Users &amp; Roles</h1>
          <p>Review accounts and role assignments across SoulNova.</p>
        </div>
        <div className="admissions-actions">
          {superAdmin && (
            <button className="secondary-button" onClick={() => setShowDemoSetup((value) => !value)}>
              <ShieldCheck size={15} /> Set up demo accounts
            </button>
          )}
          {canInvite && (
            <button className="primary-button" onClick={() => setShowInvite((value) => !value)}>
              <Users size={15} /> Invite user
            </button>
          )}
          <button
            className="secondary-button"
            onClick={() => void loadProfiles()}
            disabled={loading}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      {notice && <div className="academic-notice" role="status">{notice}</div>}
      {showDemoSetup && superAdmin && (
        <SuperAdminDemoAccess
          onCancel={() => setShowDemoSetup(false)}
          onComplete={() => { setShowDemoSetup(false); setNotice('Demo account setup completed.'); void loadProfiles() }}
        />
      )}
      {showInvite && (
        <div className="panel directory-panel">
          <UserProvisioningForm
            schoolId={schoolId}
            actorRole={actorRole}
            superAdmin={superAdmin}
            onCancel={() => setShowInvite(false)}
            onCreated={() => {
              setShowInvite(false)
              setNotice('Invitation sent successfully.')
              void loadProfiles()
            }}
          />
        </div>
      )}

      <div className="directory-metrics">
        <article className="metric-card">
          <div className="metric-top">
            <span>Total accounts</span>
            <div className="metric-icon"><Users size={18} /></div>
          </div>
          <div className="metric-value">{profiles.length}</div>
          <div className="metric-foot">Loaded account profiles</div>
        </article>
        <article className="metric-card">
          <div className="metric-top">
            <span>Active accounts</span>
            <div className="metric-icon"><ShieldCheck size={18} /></div>
          </div>
          <div className="metric-value">{activeCount}</div>
          <div className="metric-foot">Currently active</div>
        </article>
        <article className="metric-card">
          <div className="metric-top">
            <span>Invitations pending</span>
            <div className="metric-icon"><Users size={18} /></div>
          </div>
          <div className="metric-value">{pendingCount}</div>
          <div className="metric-foot">Awaiting activation</div>
        </article>
      </div>

      <div className="panel directory-panel">
        <div className="panel-heading">
          <div>
            <h2>Account directory</h2>
            <p>Read-only data from the secured profiles table.</p>
          </div>
        </div>
        <div className="directory-toolbar">
          <label className="table-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, phone or account ID"
            />
          </label>
          <select aria-label="Filter by role" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="all">All roles</option>
            {Object.entries(roleLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="invitation_pending">Invitation pending</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        {error && <div className="empty-state" role="alert">Could not load accounts: {error}</div>}
        {loading ? (
          <div className="empty-state">Loading secured account directory…</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ACCOUNT</th>
                  <th>ROLE</th>
                  <th>SCHOOL SCOPE</th>
                  <th>STATUS</th>
                  <th>CREATED</th>
                  {canManagePasswords && <th>SECURITY</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((profile) => (
                  <tr key={profile.id}>
                    <td>
                      <div className="school-cell">
                        <div className="school-avatar blue">
                          {profile.full_name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join('')
                            .toUpperCase()}
                        </div>
                        <div>
                          <strong>{profile.full_name}</strong>
                          <span>{profile.phone || profile.id.slice(0, 8)}</span>
                        </div>
                      </div>
                    </td>
                    <td><span className="plan-pill">{roleLabels[profile.role] ?? profile.role}</span></td>
                    <td className="student-count">
                      {profile.school_id ? profile.school_id.slice(0, 8) : 'Platform'}
                    </td>
                    <td>
                      <span
                        className={
                          'status-pill ' +
                          (profile.account_status === 'active'
                            ? 'active'
                            : profile.account_status === 'suspended'
                              ? 'suspended'
                              : 'pending')
                        }
                      >
                        <i />
                        {profile.account_status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="student-count">
                      {new Date(profile.created_at).toLocaleDateString('en-IN')}
                    </td>
                    {canManagePasswords && (
                      <td>
                        {profile.account_status === 'active' && (
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={resetBusyId === profile.id}
                            onClick={() => void sendReset(profile.id)}
                          >
                            {resetBusyId === profile.id ? 'Sending…' : 'Send reset link'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && !error && (
              <div className="empty-state">No accounts match these filters.</div>
            )}
          </div>
        )}
        <div className="table-bottom">
          <span>
            Showing <strong>{filtered.length}</strong> of <strong>{profiles.length}</strong> loaded accounts
          </span>
          <span>Maximum 500 records per refresh</span>
        </div>
      </div>
      <p className="directory-note">
        Role changes remain protected. New accounts are invited through the audited server-side provisioning workflow.
      </p>
    </section>
  )
}
