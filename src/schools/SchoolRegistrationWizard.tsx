import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'

type Props = { onClose: () => void }

const steps = ['Basic information', 'Address', 'Contacts', 'Academics', 'Modules', 'Subscription & admin']
const modules = [
  'Dashboard Management', 'School Management', 'User Management', 'Roles & Permissions',
  'Student Management', 'Teacher & Staff Management', 'Academic Management', 'Finance Management',
  'HR & Payroll', 'Transport Management', 'Library Management', 'Inventory Management',
  'Communication Management', 'Reports & Analytics', 'Security & Audit Logs', 'System Settings',
  'Integrations', 'Backup & Restore',
]

export default function SchoolRegistrationWizard({ onClose }: Props) {
  const [step, setStep] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const [selectedModules, setSelectedModules] = useState<string[]>(modules.filter(m => m !== 'HR & Payroll'))
  const [form, setForm] = useState<Record<string, string>>({
    officialName: '', displayName: '', schoolType: 'Private', board: '', email: '', phone: '',
    country: 'India', state: '', district: '', city: '', address: '', postalCode: '',
    managementName: '', managementEmail: '', principalName: '', principalEmail: '',
    officePhone: '', academicYear: '2026–2027', classes: '', sections: 'A, B, C',
    medium: 'English', startTime: '08:30', endTime: '15:30', workingDays: 'Monday–Friday',
    studentEstimate: '', teacherEstimate: '', campuses: '1', plan: 'Standard',
    startDate: '', endDate: '', studentLimit: '', adminName: '', adminEmail: '', adminPhone: '',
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
  const missing = useMemo(() => requiredByStep[step].filter(key => !form[key]?.trim()), [step, form])
  const toggleModule = (name: string) => setSelectedModules(current =>
    current.includes(name) ? current.filter(item => item !== name) : [...current, name])
  const field = (label: string, key: string, placeholder = '', type = 'text') => (
    <label className="wizard-field" key={key}>
      <span>{label}</span>
      <input type={type} value={form[key] ?? ''} placeholder={placeholder} onChange={event => update(key, event.target.value)} />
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

  if (submitted) return (
    <div className="wizard-backdrop" role="presentation">
      <section className="wizard-panel wizard-complete" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
        <div className="wizard-complete-icon"><Check size={28}/></div>
        <h2 id="wizard-title">Registration details prepared</h2>
        <p>The school registration interface is working. Supabase is not connected yet, so this preview has not created or saved a school record.</p>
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
            {field('Registration / affiliation number', 'registrationNumber', 'Optional')}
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
            {field('Academic year *', 'academicYear', '2026–2027')}{field('Classes *', 'classes', 'e.g. LKG, UKG, 1–12')}
            {field('Sections *', 'sections', 'e.g. A, B, C')}{field('Medium of instruction', 'medium')}
            {field('Working days', 'workingDays', 'Monday–Friday')}{field('Estimated students', 'studentEstimate', 'e.g. 1200', 'number')}
            {field('Estimated teachers', 'teacherEstimate', 'e.g. 65', 'number')}{field('Number of campuses', 'campuses', '1', 'number')}
            {field('School start time', 'startTime', '', 'time')}{field('School end time', 'endTime', '', 'time')}
          </div></>}
          {step === 4 && <><h3>Choose enabled ERP modules</h3><p>Only selected modules will be available to this school. HR is optional.</p><div className="wizard-module-grid">
            {modules.map(name => <label className="wizard-module" key={name}><input type="checkbox" checked={selectedModules.includes(name)} onChange={() => toggleModule(name)}/><span>{name}</span></label>)}
          </div><div className="wizard-note">{selectedModules.length} of 18 modules enabled. Schools can change eligible modules later.</div></>}
          {step === 5 && <><h3>Subscription and School Admin</h3><p>Configure the initial plan and invite the person responsible for this school.</p><div className="wizard-grid">
            {select('Subscription plan', 'plan', ['Standard', 'Professional', 'Enterprise', 'Trial'])}
            {field('Subscription start date *', 'startDate', '', 'date')}{field('Subscription end date *', 'endDate', '', 'date')}
            {field('Student licence limit *', 'studentLimit', 'e.g. 1500', 'number')}
            {field('School Admin full name *', 'adminName')}{field('School Admin email *', 'adminEmail', '', 'email')}
            {field('School Admin phone *', 'adminPhone', '+91')}
          </div><div className="wizard-note">A secure invitation and account activation will be enabled after authentication and email services are connected.</div></>}
        </div>
        <footer className="wizard-footer">
          <button className="secondary-button" onClick={() => step === 0 ? onClose() : setStep(value => value - 1)}>{step === 0 ? 'Cancel' : <><ArrowLeft size={16}/> Back</>}</button>
          <span className="wizard-validation">{missing.length ? `${missing.length} required field(s) remaining` : 'Step details look complete'}</span>
          <button className="primary-button" disabled={missing.length > 0 || (step === 4 && selectedModules.length === 0)} onClick={() => step < 5 ? setStep(value => value + 1) : setSubmitted(true)}>{step === 5 ? 'Review registration' : 'Continue'} <ArrowRight size={16}/></button>
        </footer>
      </section>
    </div>
  )
}
