import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const allowedModules = new Set([
  'dashboard', 'school_management', 'user_management', 'roles_permissions',
  'student_management', 'staff_management', 'academic_management', 'finance_management',
  'hr_payroll', 'transport_management', 'library_management', 'inventory_management',
  'communication', 'reports_analytics', 'security_audit', 'system_settings',
  'integrations', 'backup_restore',
])

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Sign in as a Super Admin to continue.' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: 'School registration service is not configured.' }, 500)
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: authData, error: authError } = await userClient.auth.getUser()
  if (authError || !authData.user) return json({ error: 'Your session is invalid or expired. Sign in again.' }, 401)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: actor, error: actorError } = await admin
    .from('profiles')
    .select('role, account_status')
    .eq('id', authData.user.id)
    .maybeSingle()

  if (actorError || actor?.role !== 'super_admin' || actor?.account_status !== 'active') {
    return json({ error: 'Only an active Super Admin can register a school.' }, 403)
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, 400)
  }

  const basic = (body.basic ?? {}) as Record<string, unknown>
  const address = (body.address ?? {}) as Record<string, unknown>
  const contacts = (body.contacts ?? {}) as Record<string, unknown>
  const academics = (body.academics ?? {}) as Record<string, unknown>
  const subscription = (body.subscription ?? {}) as Record<string, unknown>
  const schoolAdmin = (body.schoolAdmin ?? {}) as Record<string, unknown>
  const moduleKeys = Array.isArray(body.modules) ? body.modules.filter((item): item is string => typeof item === 'string') : []

  const requiredFields = [
    text(basic.officialName), text(basic.displayName), text(basic.schoolType),
    text(basic.board), text(basic.email), text(basic.phone),
    text(address.state), text(address.district), text(address.city),
    text(address.addressLine), text(address.postalCode),
    text((contacts.principal as Record<string, unknown> | undefined)?.name),
    text((contacts.principal as Record<string, unknown> | undefined)?.email),
    text(academics.academicYear), text(subscription.planId),
    text(subscription.startsOn), text(subscription.endsOn),
    text(schoolAdmin.fullName), text(schoolAdmin.email), text(schoolAdmin.phone),
  ]
  if (requiredFields.some(value => !value)) return json({ error: 'Complete all required school registration fields.' }, 400)
  if (!emailPattern.test(text(basic.email)) || !emailPattern.test(text(schoolAdmin.email))) {
    return json({ error: 'Enter valid school and School Admin email addresses.' }, 400)
  }
  if (!/^\d{5,10}$/.test(text(address.postalCode))) return json({ error: 'Enter a valid postal code.' }, 400)
  const studentLimit = Number(subscription.studentLimit)
  if (!Number.isSafeInteger(studentLimit) || studentLimit < 1) return json({ error: 'Student limit must be a positive whole number.' }, 400)
  if (text(subscription.endsOn) < text(subscription.startsOn)) return json({ error: 'Subscription end date must not be before its start date.' }, 400)
  if (moduleKeys.length === 0 || moduleKeys.some(key => !allowedModules.has(key)) || new Set(moduleKeys).size !== moduleKeys.length) {
    return json({ error: 'Select valid ERP modules. At least one module is required.' }, 400)
  }

  const schoolCode = `SN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  const schoolPayload = {
    school_code: schoolCode,
    official_name: text(basic.officialName),
    display_name: text(basic.displayName),
    school_type: text(basic.schoolType),
    board: text(basic.board),
    email: text(basic.email),
    phone: text(basic.phone),
    country: text(address.country) || 'India',
    state: text(address.state),
    district: text(address.district),
    city: text(address.city),
    address: text(address.addressLine),
    postal_code: text(address.postalCode),
    academic_year: text(academics.academicYear),
    subscription_plan: text(subscription.planId),
    subscription_status: 'Trial',
    school_status: 'Pending Verification',
    student_limit: studentLimit,
    website: text(basic.website) || null,
    registration_number: text(basic.registrationNumber) || null,
    affiliation_number: text(basic.affiliationNumber) || null,
    established_year: basic.establishedYear === null || basic.establishedYear === undefined || basic.establishedYear === ''
      ? null
      : Number.isSafeInteger(Number(basic.establishedYear)) ? Number(basic.establishedYear) : null,
    contacts,
    academic_settings: academics,
    subscription_starts_on: text(subscription.startsOn),
    subscription_ends_on: text(subscription.endsOn),
    timezone: text(address.timezone) || 'Asia/Kolkata',
  }

  let schoolId: string | null = null
  let invitedUserId: string | null = null
  try {
    const { data: school, error: schoolError } = await admin
      .from('schools').insert(schoolPayload).select('id, school_code').single()
    if (schoolError || !school) throw new Error(schoolError?.message ?? 'Could not create the school record.')
    schoolId = school.id

    const { error: modulesError } = await admin.from('school_modules').insert(
      moduleKeys.map(module_key => ({ school_id: school.id, module_key, enabled: true })),
    )
    if (modulesError) throw new Error(modulesError.message)

    const inviteOptions: { data: Record<string, unknown>; redirectTo?: string } = {
      data: { full_name: text(schoolAdmin.fullName), role: 'school_admin', school_id: school.id },
    }
    const appUrl = Deno.env.get('APP_URL')
    if (appUrl) inviteOptions.redirectTo = appUrl

    const { data: invitation, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      text(schoolAdmin.email),
      inviteOptions,
    )
    if (inviteError || !invitation.user) throw new Error(inviteError?.message ?? 'Could not invite the School Admin.')
    invitedUserId = invitation.user.id

    const { error: profileError } = await admin.from('profiles').insert({
      id: invitation.user.id,
      school_id: school.id,
      full_name: text(schoolAdmin.fullName),
      phone: text(schoolAdmin.phone),
      role: 'school_admin',
      account_status: 'invitation_pending',
    })
    if (profileError) throw new Error(profileError.message)

    await admin.from('audit_logs').insert({
      school_id: school.id,
      actor_user_id: authData.user.id,
      action: 'school.registered',
      entity_type: 'school',
      entity_id: school.id,
      details: { school_code: school.school_code, enabled_module_count: moduleKeys.length },
    })

    return json({
      success: true,
      school: { id: school.id, schoolCode: school.school_code, status: 'Pending Verification' },
      invitation: { email: text(schoolAdmin.email), status: 'sent' },
    }, 201)
  } catch (error) {
    if (invitedUserId) await admin.auth.admin.deleteUser(invitedUserId)
    if (schoolId) await admin.from('schools').delete().eq('id', schoolId)
    return json({ error: error instanceof Error ? error.message : 'School registration failed.' }, 400)
  }
})
