import { SOULNOVA_MODULES, type SoulNovaModule } from '../auth/access-control'

export type SchoolType = 'public' | 'private' | 'international' | 'other'
export type SchoolStatus = 'draft' | 'pending_verification' | 'active' | 'suspended' | 'closed'
export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'payment_due' | 'cancelled'
export type SchoolAdminStatus = 'invitation_pending' | 'active' | 'suspended'

export interface SchoolContact {
  name: string
  designation: string
  email: string
  phone: string
}

export interface SchoolRegistration {
  basic: {
    officialName: string
    displayName: string
    schoolType: SchoolType | ''
    board: string
    establishedYear: number | null
    registrationNumber: string
    affiliationNumber: string
    website: string
    email: string
    phone: string
    logoPath: string | null
  }
  address: {
    country: string
    state: string
    district: string
    city: string
    addressLine: string
    postalCode: string
    timezone: string
  }
  contacts: {
    management: SchoolContact
    principal: SchoolContact
    office: SchoolContact
  }
  academics: {
    academicYear: string
    classes: string[]
    sections: string[]
    mediumOfInstruction: string
    workingDays: string[]
    schoolStartTime: string
    schoolEndTime: string
    estimatedStudents: number | null
    estimatedTeachers: number | null
    estimatedStaff: number | null
    campusCount: number
  }
  modules: SoulNovaModule[]
  subscription: {
    planId: string
    startsOn: string
    endsOn: string
    studentLimit: number | null
    status: SubscriptionStatus
    trialEndsOn: string | null
  }
  schoolAdmin: {
    fullName: string
    email: string
    phone: string
    username: string
  }
  status: SchoolStatus
}

export const createEmptySchoolRegistration = (): SchoolRegistration => ({
  basic: {
    officialName: '', displayName: '', schoolType: '', board: '',
    establishedYear: null, registrationNumber: '', affiliationNumber: '',
    website: '', email: '', phone: '', logoPath: null,
  },
  address: {
    country: 'India', state: '', district: '', city: '', addressLine: '',
    postalCode: '', timezone: 'Asia/Kolkata',
  },
  contacts: {
    management: { name: '', designation: 'Correspondent / Chairman', email: '', phone: '' },
    principal: { name: '', designation: 'Principal', email: '', phone: '' },
    office: { name: '', designation: 'Office contact', email: '', phone: '' },
  },
  academics: {
    academicYear: '', classes: [], sections: [], mediumOfInstruction: '',
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    schoolStartTime: '', schoolEndTime: '', estimatedStudents: null,
    estimatedTeachers: null, estimatedStaff: null, campusCount: 1,
  },
  modules: [...SOULNOVA_MODULES],
  subscription: {
    planId: '', startsOn: '', endsOn: '', studentLimit: null,
    status: 'trial', trialEndsOn: null,
  },
  schoolAdmin: { fullName: '', email: '', phone: '', username: '' },
  status: 'draft',
})

export interface ValidationIssue {
  field: string
  message: string
}

const required = (value: string) => value.trim().length > 0
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Validates only the fields needed to submit a complete school application. */
export function validateSchoolRegistration(data: SchoolRegistration): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const add = (field: string, message: string) => issues.push({ field, message })

  if (!required(data.basic.officialName)) add('basic.officialName', 'Enter the official school name.')
  if (!required(data.basic.displayName)) add('basic.displayName', 'Enter the school display name.')
  if (!data.basic.schoolType) add('basic.schoolType', 'Select the school type.')
  if (!required(data.basic.board)) add('basic.board', 'Select or enter the education board.')
  if (!required(data.basic.email) || !emailPattern.test(data.basic.email)) add('basic.email', 'Enter a valid school email.')
  if (!required(data.basic.phone)) add('basic.phone', 'Enter the school phone number.')

  if (!required(data.address.state)) add('address.state', 'Enter the state.')
  if (!required(data.address.district)) add('address.district', 'Enter the district.')
  if (!required(data.address.city)) add('address.city', 'Enter the city.')
  if (!required(data.address.addressLine)) add('address.addressLine', 'Enter the school address.')
  if (!/^\d{5,10}$/.test(data.address.postalCode)) add('address.postalCode', 'Enter a valid postal code.')

  if (!required(data.contacts.principal.name)) add('contacts.principal.name', 'Enter the principal name.')
  if (!required(data.contacts.principal.email) || !emailPattern.test(data.contacts.principal.email)) {
    add('contacts.principal.email', 'Enter a valid principal email.')
  }

  if (!required(data.academics.academicYear)) add('academics.academicYear', 'Select the academic year.')
  if (data.academics.classes.length === 0) add('academics.classes', 'Select at least one class.')
  if (data.academics.sections.length === 0) add('academics.sections', 'Select at least one section.')
  if (data.academics.workingDays.length === 0) add('academics.workingDays', 'Select at least one working day.')
  if (data.academics.campusCount < 1) add('academics.campusCount', 'A school must have at least one campus.')

  if (data.modules.length === 0) add('modules', 'Enable at least one ERP module.')
  if (data.modules.some((module) => !SOULNOVA_MODULES.includes(module))) add('modules', 'One or more selected modules are invalid.')

  if (!required(data.subscription.planId)) add('subscription.planId', 'Select a subscription plan.')
  if (!required(data.subscription.startsOn)) add('subscription.startsOn', 'Select the subscription start date.')
  if (!required(data.subscription.endsOn)) add('subscription.endsOn', 'Select the subscription end date.')
  if (data.subscription.startsOn && data.subscription.endsOn && data.subscription.endsOn < data.subscription.startsOn) {
    add('subscription.endsOn', 'The end date must be on or after the start date.')
  }
  if (!data.subscription.studentLimit || data.subscription.studentLimit < 1) {
    add('subscription.studentLimit', 'Enter a student limit greater than zero.')
  }

  if (!required(data.schoolAdmin.fullName)) add('schoolAdmin.fullName', 'Enter the School Admin name.')
  if (!required(data.schoolAdmin.email) || !emailPattern.test(data.schoolAdmin.email)) {
    add('schoolAdmin.email', 'Enter a valid School Admin email.')
  }
  if (!required(data.schoolAdmin.phone)) add('schoolAdmin.phone', 'Enter the School Admin phone number.')
  if (!required(data.schoolAdmin.username)) add('schoolAdmin.username', 'Enter a School Admin username.')

  return issues
}

/** Module availability is configurable per school; HR is not compulsory. */
export function setSchoolModule(
  selected: readonly SoulNovaModule[],
  module: SoulNovaModule,
  enabled: boolean,
): SoulNovaModule[] {
  if (enabled) return selected.includes(module) ? [...selected] : [...selected, module]
  return selected.filter((item) => item !== module)
}
