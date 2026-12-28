import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://soulnova-erp.onrender.com',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const validRoles = new Set(['super_admin','school_admin','principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager'])
const schoolAdminTargets = new Set(['principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager'])
const principalTargets = new Set(['teacher','student','parent'])

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Sign in to continue.' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: 'User provisioning service is not configured.' }, 500)

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: authData, error: authError } = await userClient.auth.getUser()
  if (authError || !authData.user) return json({ error: 'Your session is invalid or expired. Sign in again.' }, 401)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: actor, error: actorError } = await admin.from('profiles')
    .select('role,account_status,school_id,full_name')
    .eq('id', authData.user.id).maybeSingle()
  if (actorError || !actor || actor.account_status !== 'active') {
    return json({ error: 'An active provisioned account is required.' }, 403)
  }

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return json({ error: 'Request body must be valid JSON.' }, 400) }
  const email = text(body.email).toLowerCase()
  const fullName = text(body.full_name)
  const phone = text(body.phone)
  const targetRole = text(body.role)
  const requestedSchoolId = text(body.school_id)
  if (!emailPattern.test(email) || !fullName || !validRoles.has(targetRole)) {
    return json({ error: 'Provide a valid email, full name and supported role.' }, 400)
  }

  const isSuperAdmin = actor.role === 'super_admin'
  let schoolId: string | null = null
  if (targetRole === 'super_admin') {
    if (!isSuperAdmin) return json({ error: 'Only a Super Admin can provision another Super Admin.' }, 403)
    if (requestedSchoolId) return json({ error: 'Super Admin accounts cannot be assigned to a school.' }, 400)
  } else {
    schoolId = isSuperAdmin ? requestedSchoolId : actor.school_id
    if (!schoolId) return json({ error: 'A valid school assignment is required.' }, 400)
    if (!isSuperAdmin) {
      if (actor.role === 'school_admin' && !schoolAdminTargets.has(targetRole)) {
        return json({ error: 'Your role cannot provision this account type.' }, 403)
      }
      if (actor.role === 'principal' && !principalTargets.has(targetRole)) {
        return json({ error: 'Your role cannot provision this account type.' }, 403)
      }
      if (!['school_admin','principal'].includes(actor.role)) {
        return json({ error: 'Only a School Admin or Principal can provision school accounts.' }, 403)
      }
    }
    const { data: school, error: schoolError } = await admin.from('schools')
      .select('id,school_status').eq('id', schoolId).maybeSingle()
    if (schoolError || !school) return json({ error: 'The selected school was not found.' }, 404)
    if (!isSuperAdmin && school.school_status !== 'Active') {
      return json({ error: 'This school must be activated before user invitations can be sent.' }, 403)
    }
  }

  let invitedUserId: string | null = null
  try {
    const inviteOptions: { data: Record<string, unknown>; redirectTo?: string } = {
      data: { full_name: fullName, role: targetRole, school_id: schoolId },
    }
    const appUrl = Deno.env.get('APP_URL') ?? 'https://soulnova-erp.onrender.com/?invite=accept'
    inviteOptions.redirectTo = appUrl
    const { data: invitation, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, inviteOptions)
    if (inviteError || !invitation.user) throw new Error(inviteError?.message ?? 'Could not send the invitation.')
    invitedUserId = invitation.user.id

    const { error: profileError } = await admin.from('profiles').insert({
      id: invitation.user.id,
      school_id: schoolId,
      full_name: fullName,
      phone: phone || null,
      role: targetRole,
      account_status: 'invitation_pending',
    })
    if (profileError) throw new Error(profileError.message)

    const { error: auditError } = await admin.from('audit_logs').insert({
      school_id: schoolId,
      actor_user_id: authData.user.id,
      action: 'user.invited',
      entity_type: 'profile',
      entity_id: invitation.user.id,
      details: { role: targetRole, email },
    })
    if (auditError) throw new Error(auditError.message)

    return json({ success: true, invitation: { user_id: invitation.user.id, email, role: targetRole, status: 'invitation_pending' } }, 201)
  } catch (error) {
    if (invitedUserId) await admin.auth.admin.deleteUser(invitedUserId)
    return json({ error: error instanceof Error ? error.message : 'User provisioning failed.' }, 400)
  }
})
