import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Sign in to continue.' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) return json({ error: 'School review service is not configured.' }, 500)

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth, error: authError } = await userClient.auth.getUser()
  if (authError || !auth.user) return json({ error: 'Your session is invalid or expired.' }, 401)

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: actor, error: actorError } = await admin.from('profiles')
    .select('role,account_status').eq('id', auth.user.id).maybeSingle()
  if (actorError || actor?.role !== 'super_admin' || actor.account_status !== 'active') {
    return json({ error: 'Only an active Super Admin can review schools.' }, 403)
  }

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return json({ error: 'Request body must be valid JSON.' }, 400) }
  const schoolId = typeof body.school_id === 'string' ? body.school_id.trim() : ''
  const nextStatus = typeof body.school_status === 'string' ? body.school_status.trim() : ''
  if (!schoolId || !['Active','Suspended','Closed'].includes(nextStatus)) {
    return json({ error: 'Provide a school and a valid review status.' }, 400)
  }

  const { data: school, error: schoolError } = await admin.from('schools')
    .select('id,school_status,official_name').eq('id', schoolId).maybeSingle()
  if (schoolError || !school) return json({ error: 'School not found.' }, 404)
  const { error: updateError } = await admin.from('schools')
    .update({ school_status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', schoolId)
  if (updateError) return json({ error: updateError.message }, 400)

  const { error: auditError } = await admin.from('audit_logs').insert({
    school_id: schoolId,
    actor_user_id: auth.user.id,
    action: 'school.status_changed',
    entity_type: 'school',
    entity_id: schoolId,
    details: { previous_status: school.school_status, new_status: nextStatus },
  })
  if (auditError) return json({ error: 'School status changed, but audit logging failed: ' + auditError.message }, 500)
  return json({ success: true, school: { id: schoolId, official_name: school.official_name, school_status: nextStatus } })
})
