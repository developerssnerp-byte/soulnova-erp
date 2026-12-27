import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { LogOut, Plus, Search, RefreshCw } from 'lucide-react'

type Props = { schoolId: string; role: 'school_admin' | 'principal'; fullName: string }
type Application = {
  id: string; application_number: string; applicant_first_name: string; applicant_last_name: string | null
  guardian_name: string; guardian_phone: string; status: string; created_at: string
  classes?: { name: string } | null
}
type Option = { id: string; name: string }

export default function AdmissionsWorkspace({ schoolId, role, fullName }: Props) {
  const [items, setItems] = useState<Application[]>([])
  const [years, setYears] = useState<Option[]>([])
  const [classes, setClasses] = useState<Option[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ first: '', last: '', guardian: '', phone: '', year: '', classId: '' })

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const [apps, academicYears, schoolClasses] = await Promise.all([
      supabase.from('admission_applications').select('id, application_number, applicant_first_name, applicant_last_name, guardian_name, guardian_phone, status, created_at').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(200),
      supabase.from('academic_years').select('id, name').eq('school_id', schoolId).order('name', { ascending: false }),
      supabase.from('classes').select('id, name').eq('school_id', schoolId).order('name'),
    ])
    const failed = [apps, academicYears, schoolClasses].find(result => result.error)
    if (failed?.error) setError(failed.error.message)
    else { setItems((apps.data ?? []) as Application[]); setYears((academicYears.data ?? []) as Option[]); setClasses((schoolClasses.data ?? []) as Option[]) }
    setLoading(false)
  }, [schoolId])

  useEffect(() => { void load() }, [load])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const number = `ADM-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const { data: auth } = await supabase.auth.getUser()
    const { error: insertError } = await supabase.from('admission_applications').insert({
      school_id: schoolId, application_number: number, academic_year_id: form.year,
      applying_class_id: form.classId, applicant_first_name: form.first.trim(),
      applicant_last_name: form.last.trim() || null, guardian_name: form.guardian.trim(),
      guardian_phone: form.phone.trim(), created_by: auth.user?.id ?? null, status: 'submitted', submitted_at: new Date().toISOString(),
    })
    setSaving(false)
    if (insertError) { setError(insertError.message); return }
    setForm({ first: '', last: '', guardian: '', phone: '', year: '', classId: '' })
    setShowForm(false); await load()
  }

  async function changeStatus(id: string, status: string) {
    if (!supabase) return
    const { data: auth } = await supabase.auth.getUser()
    const { error: updateError } = await supabase.from('admission_applications').update({
      status, reviewed_at: new Date().toISOString(), reviewed_by: auth.user?.id ?? null,
    }).eq('id', id).eq('school_id', schoolId)
    if (updateError) setError(updateError.message)
    else await load()
  }

  const filtered = items.filter(item => `${item.application_number} ${item.applicant_first_name} ${item.applicant_last_name ?? ''} ${item.guardian_phone}`.toLowerCase().includes(query.toLowerCase()))
  const counts = ['submitted','under_review','approved','rejected'].map(status => ({ status, count: items.filter(item => item.status === status).length }))
  return <main className="admissions-shell">
    <header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL WORKSPACE</div><h1>Admissions</h1><p>Welcome, {fullName}. Manage applications for your assigned school.</p></div><button className="secondary-button" onClick={() => void supabase?.auth.signOut()}><LogOut size={16}/> Sign out</button></header>
    <section className="admissions-metrics">{counts.map(item => <article className="metric-card" key={item.status}><span>{item.status.replace('_',' ')}</span><strong>{item.count}</strong></article>)}</section>
    <section className="panel admissions-panel"><div className="panel-heading"><div><h2>Applications</h2><p>Only records permitted by your school account are shown.</p></div><div className="admissions-actions"><button className="secondary-button" onClick={() => void load()}><RefreshCw size={15}/> Refresh</button><button className="primary-button" onClick={() => setShowForm(value => !value)}><Plus size={16}/> New application</button></div></div>
    {error && <div className="wizard-error" role="alert">{error}</div>}
    {showForm && <form className="admission-form" onSubmit={submit}><label className="wizard-field">Applicant first name<input required value={form.first} onChange={e=>setForm({...form,first:e.target.value})}/></label><label className="wizard-field">Last name<input value={form.last} onChange={e=>setForm({...form,last:e.target.value})}/></label><label className="wizard-field">Guardian name<input required value={form.guardian} onChange={e=>setForm({...form,guardian:e.target.value})}/></label><label className="wizard-field">Guardian phone<input required type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label><label className="wizard-field">Academic year<select required value={form.year} onChange={e=>setForm({...form,year:e.target.value})}><option value="">Select year</option>{years.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label><label className="wizard-field">Applying class<select required value={form.classId} onChange={e=>setForm({...form,classId:e.target.value})}><option value="">Select class</option>{classes.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label><div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancel</button><button className="primary-button" disabled={saving || !years.length || !classes.length}>{saving ? 'Saving…' : 'Submit application'}</button></div></form>}
    <div className="table-toolbar"><label className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search applicant, number or phone"/></label></div>
    <div className="table-scroll"><table><thead><tr><th>APPLICATION</th><th>APPLICANT</th><th>GUARDIAN</th><th>SUBMITTED</th><th>STATUS</th><th>REVIEW</th></tr></thead><tbody>{filtered.map(item=><tr key={item.id}><td>{item.application_number}</td><td>{item.applicant_first_name} {item.applicant_last_name ?? ''}</td><td>{item.guardian_name}<br/>{item.guardian_phone}</td><td>{new Date(item.created_at).toLocaleDateString('en-IN')}</td><td><span className="plan-pill">{item.status.replace('_',' ')}</span></td><td><select aria-label={`Update ${item.application_number} status`} value={item.status} onChange={e=>void changeStatus(item.id,e.target.value)}><option value="submitted">Submitted</option><option value="under_review">Under review</option><option value="rejected">Rejected</option><option value="withdrawn">Withdrawn</option></select></td></tr>)}</tbody></table>{loading ? <div className="empty-state">Loading applications…</div> : filtered.length===0 ? <div className="empty-state">No applications found. Add the first application to begin.</div> : null}</div>
    </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>School workspace • {role.replace('_',' ')}</span></footer>
  </main>
}
