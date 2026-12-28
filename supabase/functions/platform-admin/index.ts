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
  if (!url || !anonKey || !serviceKey) return json({ error: 'Platform reporting service is not configured.' }, 500)

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth, error: authError } = await userClient.auth.getUser()
  if (authError || !auth.user) return json({ error: 'Your session is invalid or expired.' }, 401)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: actor, error: actorError } = await admin.from('profiles')
    .select('role,account_status').eq('id', auth.user.id).maybeSingle()
  if (actorError || actor?.role !== 'super_admin' || actor.account_status !== 'active') {
    return json({ error: 'Only an active Super Admin can view platform-wide summaries.' }, 403)
  }

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return json({ error: 'Request body must be valid JSON.' }, 400) }
  const action = typeof body.action === 'string' ? body.action : ''
  const validAudience = new Set(['school_admin','principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager'])

  if (action === 'list_announcements') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) {
      return json({ error: 'Choose a valid school.' }, 400)
    }
    const { data, error } = await admin.from('school_announcements')
      .select('id,title,body,audience,status,publish_at,created_at')
      .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(50)
    if (error) return json({ error: 'Could not load school announcements: ' + error.message }, 500)
    return json({ success: true, announcements: data ?? [] })
  }

  if (action === 'create_announcement') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const announcementBody = typeof body.body === 'string' ? body.body.trim() : ''
    const audience = Array.isArray(body.audience) ? body.audience.filter((value): value is string => typeof value === 'string') : []
    const status = body.status === 'published' ? 'published' : body.status === 'draft' ? 'draft' : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    if (!title || title.length > 180) return json({ error: 'Announcement title is required and must be 180 characters or fewer.' }, 400)
    if (!announcementBody || announcementBody.length > 12000) return json({ error: 'Announcement message is required and must be 12,000 characters or fewer.' }, 400)
    if (!audience.length || audience.length > validAudience.size || audience.some(role => !validAudience.has(role))) return json({ error: 'Choose one or more valid school audiences.' }, 400)
    if (!status) return json({ error: 'Choose whether to save a draft or publish now.' }, 400)
    const { data: school, error: schoolLookupError } = await admin.from('schools').select('id').eq('id', schoolId).maybeSingle()
    if (schoolLookupError || !school) return json({ error: 'The selected school could not be found.' }, 404)
    const { data: created, error: createError } = await admin.from('school_announcements').insert({
      school_id: schoolId, title, body: announcementBody, audience: [...new Set(audience)],
      status, publish_at: status === 'published' ? new Date().toISOString() : null,
      created_by: auth.user.id,
    }).select('id,title,body,audience,status,publish_at,created_at').single()
    if (createError || !created) return json({ error: 'Announcement could not be saved: ' + (createError?.message ?? 'Unknown database error.') }, 500)
    const { error: auditError } = await admin.from('audit_logs').insert({
      school_id: schoolId, actor_user_id: auth.user.id, action: 'platform_announcement_' + status,
      entity_type: 'school_announcement', entity_id: created.id,
      details: { title, audience: [...new Set(audience)], status, source: 'super_admin_workspace' },
    })
    if (auditError) {
      await admin.from('school_announcements').delete().eq('id', created.id).eq('school_id', schoolId)
      return json({ error: 'The announcement was not retained because its audit record could not be written.' }, 500)
    }
    return json({ success: true, announcement: created })
  }

  const requestedSection = typeof body.section === 'string' ? body.section : 'overview'
  const allowed = new Set(['overview','academics','finance','hr','transport','library','communication','reports'])
  if (!allowed.has(requestedSection)) return json({ error: 'Unsupported platform section.' }, 400)

  const { data: schools, error: schoolError } = await admin.from('schools')
    .select('id,official_name,display_name,school_code,school_status')
    .order('official_name').limit(500)
  if (schoolError) return json({ error: 'Could not load platform schools: ' + schoolError.message }, 500)

  const metricTables: Record<string,string[]> = {
    overview: ['students','profiles','attendance_records','exams','fee_invoices','transport_student_assignments','library_books','staff_leave_requests','homework_assignments','parent_teacher_conversations'],
    academics: ['students','classes','subjects','exams','exam_marks','homework_assignments'],
    finance: ['fee_invoices','fee_payments','staff_salary_profiles','payroll_runs'],
    hr: ['profiles','staff_salary_profiles','payroll_runs','staff_leave_requests'],
    transport: ['transport_routes','transport_vehicles','transport_student_assignments'],
    library: ['library_books'],
    communication: ['school_announcements','parent_teacher_conversations','parent_teacher_messages'],
    reports: ['students','attendance_records','exam_marks','fee_invoices','fee_payments'],
  }
  const tables = metricTables[requestedSection]
  try {
    const rows = await Promise.all((schools ?? []).map(async (school) => {
      const counts = await Promise.all(tables.map(async (table) => {
        let query = admin.from(table).select('id', { count: 'exact', head: true }).eq('school_id', school.id)
        if (table === 'profiles') query = query.in('role', ['school_admin','principal','accountant','hr_manager','teacher','librarian','transport_manager'])
        const { count, error } = await query
        if (error) throw new Error(table + ': ' + error.message)
        return [table, count ?? 0] as const
      }))
      return {
        school_id: school.id,
        school_name: school.display_name || school.official_name,
        school_code: school.school_code,
        school_status: school.school_status,
        metrics: Object.fromEntries(counts),
      }
    }))
    return json({ success: true, section: requestedSection, schools: rows, school_count: rows.length })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Platform summary query failed.' }, 500)
  }
})
