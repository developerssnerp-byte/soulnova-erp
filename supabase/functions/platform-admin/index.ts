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
  const requestedSection = typeof body.section === 'string' ? body.section : 'overview'
  const allowed = new Set(['overview','academics','finance','hr','transport','library','communication','reports'])
  if (!allowed.has(requestedSection)) return json({ error: 'Unsupported platform section.' }, 400)

  const { data: schools, error: schoolError } = await admin.from('schools')
    .select('id,official_name,display_name,school_code,school_status,subscription_plan,subscription_status')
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
        subscription_plan: school.subscription_plan,
        subscription_status: school.subscription_status,
        metrics: Object.fromEntries(counts),
      }
    }))
    return json({ success: true, section: requestedSection, schools: rows, school_count: rows.length })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Platform summary query failed.' }, 500)
  }
})
