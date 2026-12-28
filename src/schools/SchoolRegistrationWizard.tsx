import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, LoaderCircle, X } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

type Props = { onClose: () => void }
type RegistrationResult = {
  school?: { schoolCode?: string; status?: string }
  invitation?: { email?: string; status?: string }
}

const steps = ['Basic information', 'Address', 'Contacts', 'Academics', 'Modules', 'Subscription & admin']
const moduleOptions = [
  { key: 'dashboard', label: 'Dashboard Management' },
  { key: 'school_management', label: 'School Management' },
  { key: 'user_management', label: 'User Management' },
  { key: 'roles_permissions', label: 'Roles & Permissions' },
  { key: 'student_management', label: 'Student Management' },
  { key: 'staff_management', label: 'Teacher & Staff Management' },
  { key: 'academic_management', label: 'Academic Management' },
  { key: 'finance_management', label: 'Finance Management' },
  { key: 'hr_payroll', label: 'HR & Payroll' },
  { key: 'transport_management', label: 'Transport Management' },
  { key: 'library_management', label: 'Library Management' },
  { key: 'inventory_management', label: 'Inventory Management' },
  { key: 'communication', label: 'Communication Management' },
  { key: 'reports_analytics', label: 'Reports & Analytics' },
  { key: 'security_audit', label: 'Security & Audit Logs' },
  { key: 'system_settings', label: 'System Settings' },
  { key: 'integrations', label: 'Integrations' },
  { key: 'backup_restore', label: 'Backup & Restore' },
]
const splitList = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean)
const optionalNumber = (value: string) => value.trim() ? Number(value) : null

export default function SchoolRegistrationWizard({ onClose }: Props) {
  const [step, setStep] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<RegistrationResult | null>(null)
  const [selectedModules, setSelectedModules] = useState<string[]>(
    moduleOptions.filter(module => module.key !== 'hr_payroll').map(module => module.key),
  )
  const [form, setForm] = useState<Record<string, string>>({
    officialName: '', displayName: '', schoolType: 'Private', board: '', email: '', phone: '',
    website: '', registrationNumber: '', affiliationNumber: '',
    country: 'India', state: '', district: '', city: '', address: '', postalCode: '',
    managementName: '', managementEmail: '', principalName: '', principalEmail: '',
    officePhone: '', academicYear: '2026–2027', classes: '', sections: 'A, B, C',
    medium: 'English', startTime: '08:30', endTime: '15:30', workingDays: 'Monday–Friday',
    studentEstimate: '', teacherEstimate: '', staffEstimate: '', campuses: '1',
    plan: 'Standard', startDate: '', endDate: '', studentLimit: '',
    adminName: '', adminEmail: '', adminPhone: '',
  })

  const update = (key: string, value: string) => setForm(current => ({ ...current, [key]: value }))
  const requiredByStep: Record<number, string[]> = {
    0: ['officialName', 'displayName', 'board', 'email', 'phone'],
    1: ['state', 'district', 'city', 'address', 'postalCode'],
    2: ['principalName', 'principalEmail'],
    3: ['academicYear', 'classes', 'sections'],
    4: [],
    5: ['plan', 'startDate', 'endDate', 'studentLimit', 'adminName', 'adminEmail', 'adminPhone'],
  }
  const missing = requiredByStep[step].filter(key => !form[key]?.trim())
  const emailInvalid = (value: string) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  const stepError = step === 0 && form.email && emailInvalid(form.email)
    ? 'Enter a valid school email.'
    : step === 1 && form.postalCode && !/^\d{5,10}$/.test(form.postalCode)
      ? 'Enter a valid postal code.'
      : step === 2 && form.principalEmail && emailInvalid(form.principalEmail)
        ? 'Enter a valid principal email.'
        : step === 5 && form.adminEmail && emailInvalid(form.adminEmail)
          ? 'Enter a valid School Admin email.'
          : step === 5 && form.startDate && form.endDate && form.endDate < form.startDate
            ? 'Subscription end date must be on or after its start date.'
            : ''

  const toggleModule = (key: string) => setSelectedModules(current =>
    current.includes(key) ? current.filter(item => item !== key) : [...current, key])

  const field = (label: string, key: string, placeholder = '', type = 'text') => (
    <label className="wizard-field" key={key}>
      <span>{label}</span>
      <input type={type} value={form[key] ?? ''} placeholder={placeholder}
        onChange={event => update(key, event.target.value)} />
    </label>
  )
  const select = (label: string, key: string, options: string[]) => (
    <label className="wizard-field" key={key}>
      <span>{label}</span>
      <select value={form[key] ?? ''} onChange={event => update(key, event.target.value)}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  )

  async function createSchool() {
    if (!supabase || !isSupabaseConfigured) {
      setError('Supabase is not configured. Add the project URL and publishable key, then try again.')
      return
    }
    if (emailInvalid(form.email) || emailInvalid(form.principalEmail) || emailInvalid(form.adminEmail)) {
      setError('Check the school, Principal and School Admin email addresses.')
      return
    }
    if (form.endDate < form.startDate) {
      setError('Subscription end date must be on or after its start date.')
      return
    }
    if (selectedModules.length === 0) {
      setError('Enable at least one ERP module.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      // Refresh the Supabase session before calling the protected Edge Function.
      // This prevents a revoked/stale access token from being sent to register-school.
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession()
      if (refreshError || !refreshed.session) {
        setError('Your sign-in session has expired. Sign out, sign in again as Super Admin, and retry school registration.')
        return
      }

      const workingDays = form.workingDays.includes('–')
        ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
        : splitList(form.workingDays)
      const payload = {
        basic: {
          officialName: form.officialName,
          displayName: form.displayName,
          schoolType: form.schoolType.toLowerCase(),
          board: form.board,
          establishedYear: null,
          registrationNumber: form.registrationNumber,
          affiliationNumber: form.affiliationNumber,
          website: form.website,
          email: form.email,
          phone: form.phone,
        },
        address: {
          country: form.country,
          state: form.state,
          district: form.district,
          city: form.city,
          addressLine: form.address,
          postalCode: form.postalCode,
          timezone: 'Asia/Kolkata',
        },
        contacts: {
          management: { name: form.managementName, designation: 'Correspondent / Chairman', email: form.managementEmail, phone: '' },
          principal: { name: form.principalName, designation: 'Principal', email: form.principalEmail, phone: '' },
          office: { name: 'School Office', designation: 'Office contact', email: form.email, phone: form.officePhone || form.phone },
        },
        academics: {
          academicYear: form.academicYear,
          classes: splitList(form.classes),
          sections: splitList(form.sections),
          mediumOfInstruction: form.medium,
          workingDays,
          schoolStartTime: form.startTime,
          schoolEndTime: form.endTime,
          estimatedStudents: optionalNumber(form.studentEstimate),
          estimatedTeachers: optionalNumber(form.teacherEstimate),
          estimatedStaff: optionalNumber(form.staffEstimate),
          campusCount: Number(form.campuses) || 1,
        },
        modules: selectedModules,
        subscription: {
          planId: form.plan.toLowerCase(),
          startsOn: form.startDate,
          endsOn: form.endDate,
          studentLimit: Number(form.studentLimit),
          status: 'trial',
        },
        schoolAdmin: {
          fullName: form.adminName,
          email: form.adminEmail,
          phone: form.adminPhone,
        },
      }

      const { data, error: invokeError } = await supabase.functions.invoke('register-school', { body: payload })
      if (invokeError) {
        setError(invokeError.message || 'School registration failed. Please try again.')
        return
      }
      if (data?.error || !data?.success) {
        setError(data?.error || 'The registration service returned an unexpected response.')
        return
      }
      setResult(data as RegistrationResult)
      setSubmitted(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'School registration failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) return (
    <div className="wizard-backdrop" role="presentation">
      <section className="wizard-panel wizard-complete" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
        <div className="wizard-complete-icon"><Check size={28}/></div>
        <h2 id="wizard-title">School registration submitted</h2>
        <p><strong>{form.displayName}</strong> has been created with status <strong>{result?.school?.status ?? 'Pending Verification'}</strong>.</p>
        {result?.school?.schoolCode && <p className="wizard-note">School code: <strong>{result.school.schoolCode}</strong></p>}
        {result?.invitation?.email && <p className="wizard-note">School Admin invitation sent to <strong>{result.invitation.email}</strong>.</p>}
        <button className="primary-button" onClick={onClose}>Return to dashboard</button>
      </section>
    </div>
  )

  return (
    <div className="wizard-backdrop">
      <section className="wizard-panel" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
        <header className="wizard-header">
          <div><span className="wizard-eyebrow">SUPER ADMIN · SCHOOL ONBOARDING</span><h2 id="wizard-title">Register a new school</h2><p>Set up the school workspace and its first administrator.</p></div>
          <button className="icon-button" aria-label="Close registration" onClick={onClose}><X size={20}/></button>
        </header>
        <div className="wizard-progress" aria-label={`Step ${step + 1} of 6`}>
          {steps.map((name, index) => <div className={index <= step ? 'wizard-step active' : 'wizard-step'} key={name}><span>{index < step ? <Check size={13}/> : index + 1}</span><small>{name}</small></div>)}
        </div>
        <div className="wizard-body">
          {step === 0 && <><h3>Basic school information</h3><p>Enter the official identity and primary contact details.</p><div className="wizard-grid">
            {field('Official school name *', 'officialName', 'e.g. Greenfield Public School')}
            {field('Display name *', 'displayName', 'Name shown in the app')}
            {select('School type', 'schoolType', ['Private', 'Public', 'International', 'Other'])}
            {field('Education board *', 'board', 'CBSE / ICSE / State Board')}
            {field('School email *', 'email', 'office@school.edu', 'email')}
            {field('School phone *', 'phone', '+91')}
            {field('Website', 'website', 'https://')}
            {field('Registration number', 'registrationNumber', 'Optional')}
            {field('Affiliation number', 'affiliationNumber', 'Optional')}
          </div></>}
          {step === 1 && <><h3>School address</h3><p>Used for school records, regional settings and communication.</p><div className="wizard-grid">
            {field('Country', 'country')}{field('State *', 'state')}{field('District *', 'district')}{field('City *', 'city')}
            {field('Postal code *', 'postalCode')}{field('Full address *', 'address')}
          </div></>}
          {step === 2 && <><h3>Management and school contacts</h3><p>Provide the key contacts for verification and administration.</p><div className="wizard-grid">
            {field('Correspondent / chairman name', 'managementName')}{field('Management email', 'managementEmail', '', 'email')}
            {field('Principal name *', 'principalName')}{field('Principal email *', 'principalEmail', '', 'email')}
            {field('Office contact phone', 'officePhone', '+91')}
          </div></>}
          {step === 3 && <><h3>Academic configuration</h3><p>Initial academic settings can be changed later by authorized school staff.</p><div className="wizard-grid">
            {field('Academic year *', 'academicYear', '2026–2027')}{field('Classes *', 'classes', 'Separate with commas')}
            {field('Sections *', 'sections', 'e.g. A, B, C')}{field('Medium of instruction', 'medium')}
            {field('Working days', 'workingDays', 'Monday–Friday or comma-separated')}
            {field('Estimated students', 'studentEstimate', 'e.g. 1200', 'number')}
            {field('Estimated teachers', 'teacherEstimate', 'e.g. 65', 'number')}
            {field('Estimated non-teaching staff', 'staffEstimate', 'Optional', 'number')}
            {field('Number of campuses', 'campuses', '1', 'number')}
            {field('School start time', 'startTime', '', 'time')}{field('School end time', 'endTime', '', 'time')}
          </div></>}
          {step === 4 && <><h3>Choose enabled ERP modules</h3><p>Only selected modules will be available to this school. HR is optional.</p><div className="wizard-module-grid">
            {moduleOptions.map(module => <label className="wizard-module" key={module.key}><input type="checkbox" checked={selectedModules.includes(module.key)} onChange={() => toggleModule(module.key)}/><span>{module.label}</span></label>)}
          </div><div className="wizard-note">{selectedModules.length} of 18 modules enabled. Schools can change eligible modules later.</div></>}
          {step === 5 && <><h3>Subscription and School Admin</h3><p>Configure the initial plan and invite the person responsible for this school.</p><div className="wizard-grid">
            {select('Subscription plan', 'plan', ['Standard', 'Professional', 'Enterprise', 'Trial'])}
            {field('Subscription start date *', 'startDate', '', 'date')}{field('Subscription end date *', 'endDate', '', 'date')}
            {field('Student licence limit *', 'studentLimit', 'e.g. 1500', 'number')}
            {field('School Admin full name *', 'adminName')}{field('School Admin email *', 'adminEmail', '', 'email')}
            {field('School Admin phone *', 'adminPhone', '+91')}
          </div><div className="wizard-note">The School Admin receives an email invitation. Their account remains pending until they accept and activate it.</div></>}
          {error && <p className="wizard-error" role="alert">{error}</p>}
        </div>
        <footer className="wizard-footer">
          <button className="secondary-button" disabled={submitting} onClick={() => step === 0 ? onClose() : setStep(value => value - 1)}>{step === 0 ? 'Cancel' : <><ArrowLeft size={16}/> Back</>}</button>
          <span className="wizard-validation">{stepError || (missing.length ? `${missing.length} required field(s) remaining` : 'Step details look complete')}</span>
          <button className="primary-button" disabled={submitting || missing.length > 0 || Boolean(stepError) || (step === 4 && selectedModules.length === 0)}
            onClick={() => step < 5 ? setStep(value => value + 1) : void createSchool()}>
            {submitting ? <><LoaderCircle size={16} className="spin"/> Creating…</> : step === 5 ? 'Create school' : 'Continue'} {!submitting && <ArrowRight size={16}/>}
          </button>
        </footer>
      </section>
    </div>
  )
}
