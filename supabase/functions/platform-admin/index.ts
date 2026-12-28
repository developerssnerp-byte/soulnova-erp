import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://soulnova-erp.onrender.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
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
  const auditPlatformRead = async (schoolId: string, actionName: string, entityType: string, rowCount: number) => {
    const { error } = await admin.from('audit_logs').insert({
      school_id: schoolId, actor_user_id: auth.user.id, action: actionName,
      entity_type: entityType, details: { row_count: rowCount, source: 'super_admin_workspace' },
    })
    return !error
  }

  if (action === 'list_published_report_cards') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: marks, error: marksError } = await admin.from('exam_marks')
      .select('student_id,exam_subject_id,marks_obtained').eq('school_id', schoolId).limit(20000)
    if (marksError) return json({ error: 'Could not load exam marks: ' + marksError.message }, 500)
    if (!(await auditPlatformRead(schoolId, 'platform_report_cards_viewed', 'student_report_card', marks?.length ?? 0))) return json({ error: 'Report card access could not be audit logged.' }, 500)
    const subjectIds = [...new Set((marks ?? []).map(row => row.exam_subject_id))]
    const studentIds = [...new Set((marks ?? []).map(row => row.student_id))]
    if (!subjectIds.length || !studentIds.length) return json({ success: true, report_cards: [] })
    const [subjectsResult, studentsResult] = await Promise.all([
      admin.from('exam_subjects').select('id,exam_id,max_marks,passing_marks').eq('school_id', schoolId).in('id', subjectIds),
      admin.from('students').select('id,admission_number,first_name,last_name').eq('school_id', schoolId).in('id', studentIds),
    ])
    const failed = [subjectsResult, studentsResult].find(result => result.error)
    if (failed?.error) return json({ error: 'Could not load report card details: ' + failed.error.message }, 500)
    const subjects = new Map((subjectsResult.data ?? []).map(row => [row.id, row]))
    const examIds = [...new Set((subjectsResult.data ?? []).map(row => row.exam_id))]
    const { data: exams, error: examsError } = examIds.length
      ? await admin.from('exams').select('id,name,academic_year_id,status').eq('school_id', schoolId).in('id', examIds).eq('status', 'published')
      : { data: [], error: null }
    if (examsError) return json({ error: 'Could not load published exams: ' + examsError.message }, 500)
    const examMap = new Map((exams ?? []).map(row => [row.id, row]))
    const studentMap = new Map((studentsResult.data ?? []).map(row => [row.id, row]))
    const grouped = new Map<string, { student_id: string; exam_id: string; subject_count: number; marks_obtained: number; maximum_marks: number; subjects_passed: number }>()
    for (const mark of marks ?? []) {
      const subject = subjects.get(mark.exam_subject_id)
      if (!subject || !examMap.has(subject.exam_id)) continue
      const key = mark.student_id + ':' + subject.exam_id
      const group = grouped.get(key) ?? { student_id: mark.student_id, exam_id: subject.exam_id, subject_count: 0, marks_obtained: 0, maximum_marks: 0, subjects_passed: 0 }
      const obtained = Number(mark.marks_obtained ?? 0)
      group.subject_count += 1
      group.marks_obtained += obtained
      group.maximum_marks += Number(subject.max_marks)
      if (obtained >= Number(subject.passing_marks)) group.subjects_passed += 1
      grouped.set(key, group)
    }
    const reportCards = [...grouped.values()].map(group => {
      const student = studentMap.get(group.student_id)
      const exam = examMap.get(group.exam_id)
      const percentage = group.maximum_marks ? Math.round((group.marks_obtained / group.maximum_marks) * 10000) / 100 : 0
      return {
        ...group, admission_number: student?.admission_number ?? '',
        first_name: student?.first_name ?? '', last_name: student?.last_name ?? null,
        exam_name: exam?.name ?? '', academic_year_id: exam?.academic_year_id ?? null,
        percentage, result: group.subjects_passed === group.subject_count ? 'Pass' : 'Needs improvement',
      }
    }).sort((a, b) => a.exam_name.localeCompare(b.exam_name)).slice(0, 250)
    return json({ success: true, report_cards: reportCards })
  }

  if (action === 'list_school_fee_ledger') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: invoices, error } = await admin.from('fee_invoices')
      .select('id,student_id,invoice_number,title,amount,due_date,status,created_at')
      .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(100)
    if (error) return json({ error: 'Could not load the school fee ledger: ' + error.message }, 500)
    const studentIds = [...new Set((invoices ?? []).map(row => row.student_id))]
    const invoiceIds = (invoices ?? []).map(row => row.id)
    const [studentsResult, paymentsResult] = await Promise.all([
      studentIds.length ? admin.from('students').select('id,first_name,last_name,admission_number').eq('school_id', schoolId).in('id', studentIds) : Promise.resolve({ data: [], error: null }),
      invoiceIds.length ? admin.from('fee_payments').select('id,invoice_id,amount').eq('school_id', schoolId).in('invoice_id', invoiceIds).order('paid_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
    ])
    const failed = [studentsResult, paymentsResult].find(result => result.error)
    if (failed?.error) return json({ error: 'Could not load fee ledger details: ' + failed.error.message }, 500)
    const students = new Map((studentsResult.data ?? []).map(row => [row.id, row]))
    const paymentsByInvoice = new Map<string, unknown[]>()
    for (const payment of paymentsResult.data ?? []) {
      const existing = paymentsByInvoice.get(payment.invoice_id) ?? []
      existing.push(payment)
      paymentsByInvoice.set(payment.invoice_id, existing)
    }
    if (!(await auditPlatformRead(schoolId, 'platform_school_fee_ledger_viewed', 'fee_invoice', invoices?.length ?? 0))) return json({ error: 'Fee ledger access could not be audit logged.' }, 500)
    return json({ success: true, invoices: (invoices ?? []).map(row => ({
      ...row, student: students.get(row.student_id) ?? null, payments: paymentsByInvoice.get(row.id) ?? [],
    })) })
  }

  if (action === 'list_library_loans') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: loans, error } = await admin.from('library_loans')
      .select('id,book_id,student_id,issued_at,due_on,returned_at,status')
      .eq('school_id', schoolId).order('issued_at', { ascending: false }).limit(200)
    if (error) return json({ error: 'Could not load library circulation: ' + error.message }, 500)
    const bookIds = [...new Set((loans ?? []).map(row => row.book_id))]
    const studentIds = [...new Set((loans ?? []).map(row => row.student_id))]
    const [booksResult, studentsResult] = await Promise.all([
      bookIds.length ? admin.from('library_books').select('id,title,author,isbn').eq('school_id', schoolId).in('id', bookIds) : Promise.resolve({ data: [], error: null }),
      studentIds.length ? admin.from('students').select('id,first_name,last_name,admission_number').eq('school_id', schoolId).in('id', studentIds) : Promise.resolve({ data: [], error: null }),
    ])
    const failed = [booksResult, studentsResult].find(result => result.error)
    if (failed?.error) return json({ error: 'Could not load circulation details: ' + failed.error.message }, 500)
    const books = new Map((booksResult.data ?? []).map(row => [row.id, row]))
    const students = new Map((studentsResult.data ?? []).map(row => [row.id, row]))
    if (!(await auditPlatformRead(schoolId, 'platform_library_circulation_viewed', 'library_loan', loans?.length ?? 0))) return json({ error: 'Library circulation access could not be audit logged.' }, 500)
    return json({ success: true, loans: (loans ?? []).map(row => ({
      ...row, book: books.get(row.book_id) ?? null, student: students.get(row.student_id) ?? null,
    })) })
  }

  if (action === 'return_library_loan') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    const loanId = typeof body.loan_id === 'string' ? body.loan_id : ''
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidPattern.test(schoolId) || !uuidPattern.test(loanId)) return json({ error: 'Choose a valid school and library loan.' }, 400)
    const { data: loan, error: lookupError } = await admin.from('library_loans')
      .select('id,book_id,student_id,status,due_on').eq('id', loanId).eq('school_id', schoolId).maybeSingle()
    if (lookupError || !loan) return json({ error: 'Library loan was not found in the selected school.' }, 404)
    if (loan.status !== 'issued') return json({ error: 'Only currently issued books can be returned.' }, 409)
    const returnedAt = new Date().toISOString()
    const { data: audit, error: auditError } = await admin.from('audit_logs').insert({
      school_id: schoolId, actor_user_id: auth.user.id, action: 'platform_library_return',
      entity_type: 'library_loan', entity_id: loanId,
      details: { book_id: loan.book_id, student_id: loan.student_id, due_on: loan.due_on, returned_at: returnedAt, source: 'super_admin_workspace' },
    }).select('id').single()
    if (auditError || !audit) return json({ error: 'The return could not proceed because its audit record could not be created.' }, 500)
    const { data: updated, error: updateError } = await admin.from('library_loans')
      .update({ status: 'returned', returned_at: returnedAt })
      .eq('id', loanId).eq('school_id', schoolId).eq('status', 'issued')
      .select('id,status,returned_at').maybeSingle()
    if (updateError || !updated) {
      await admin.from('audit_logs').delete().eq('id', audit.id)
      return json({ error: 'The book could not be returned. The loan may already have been closed.' }, 409)
    }
    return json({ success: true, loan: updated })
  }

  if (action === 'list_transport_assignments') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: assignments, error } = await admin.from('transport_student_assignments')
      .select('id,student_id,route_id,vehicle_id,pickup_point,dropoff_point,starts_on,ends_on,is_active,created_at')
      .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(200)
    if (error) return json({ error: 'Could not load transport assignments: ' + error.message }, 500)
    const studentIds = [...new Set((assignments ?? []).map(row => row.student_id))]
    const routeIds = [...new Set((assignments ?? []).map(row => row.route_id))]
    const vehicleIds = [...new Set((assignments ?? []).flatMap(row => row.vehicle_id ? [row.vehicle_id] : []))]
    const [studentsResult, routesResult, vehiclesResult] = await Promise.all([
      studentIds.length ? admin.from('students').select('id,first_name,last_name,admission_number').eq('school_id', schoolId).in('id', studentIds) : Promise.resolve({ data: [], error: null }),
      routeIds.length ? admin.from('transport_routes').select('id,route_code,route_name').eq('school_id', schoolId).in('id', routeIds) : Promise.resolve({ data: [], error: null }),
      vehicleIds.length ? admin.from('transport_vehicles').select('id,registration_number').eq('school_id', schoolId).in('id', vehicleIds) : Promise.resolve({ data: [], error: null }),
    ])
    const failed = [studentsResult, routesResult, vehiclesResult].find(result => result.error)
    if (failed?.error) return json({ error: 'Could not load transport assignment details: ' + failed.error.message }, 500)
    const students = new Map((studentsResult.data ?? []).map(row => [row.id, row]))
    const routes = new Map((routesResult.data ?? []).map(row => [row.id, row]))
    const vehicles = new Map((vehiclesResult.data ?? []).map(row => [row.id, row]))
    if (!(await auditPlatformRead(schoolId, 'platform_transport_assignments_viewed', 'transport_student_assignment', assignments?.length ?? 0))) return json({ error: 'Transport register access could not be audit logged.' }, 500)
    return json({ success: true, assignments: (assignments ?? []).map(row => ({
      ...row, student: students.get(row.student_id) ?? null,
      route: routes.get(row.route_id) ?? null, vehicle: row.vehicle_id ? vehicles.get(row.vehicle_id) ?? null : null,
    })) })
  }

  if (action === 'deactivate_transport_assignment') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    const assignmentId = typeof body.assignment_id === 'string' ? body.assignment_id : ''
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidPattern.test(schoolId) || !uuidPattern.test(assignmentId)) return json({ error: 'Choose a valid school and assignment.' }, 400)
    const { data: assignment, error: lookupError } = await admin.from('transport_student_assignments')
      .select('id,student_id,route_id,vehicle_id,is_active').eq('id', assignmentId).eq('school_id', schoolId).maybeSingle()
    if (lookupError || !assignment) return json({ error: 'Transport assignment was not found in the selected school.' }, 404)
    if (!assignment.is_active) return json({ error: 'This transport assignment is already inactive.' }, 409)
    const { data: updated, error: updateError } = await admin.from('transport_student_assignments')
      .update({ is_active: false }).eq('id', assignmentId).eq('school_id', schoolId).eq('is_active', true)
      .select('id,is_active').maybeSingle()
    if (updateError || !updated) return json({ error: 'Transport assignment could not be deactivated.' }, 409)
    const { error: auditError } = await admin.from('audit_logs').insert({
      school_id: schoolId, actor_user_id: auth.user.id, action: 'platform_transport_assignment_deactivated',
      entity_type: 'transport_student_assignment', entity_id: assignmentId,
      details: { student_id: assignment.student_id, route_id: assignment.route_id, vehicle_id: assignment.vehicle_id, source: 'super_admin_workspace' },
    })
    if (auditError) {
      await admin.from('transport_student_assignments').update({ is_active: true }).eq('id', assignmentId).eq('school_id', schoolId).eq('is_active', false)
      return json({ error: 'The assignment change was rolled back because its audit record could not be written.' }, 500)
    }
    return json({ success: true, assignment: updated })
  }

  if (action === 'list_school_payroll') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: runs, error } = await admin.from('payroll_runs')
      .select('id,period_start,period_end,pay_date,status,created_at')
      .eq('school_id', schoolId).order('period_start', { ascending: false }).limit(60)
    if (error) return json({ error: 'Could not load school payroll runs: ' + error.message }, 500)
    const runIds = (runs ?? []).map(row => row.id)
    const { data: entries, error: entriesError } = runIds.length
      ? await admin.from('payroll_entries').select('payroll_run_id,basic_pay,allowances,deductions,net_pay,status').eq('school_id', schoolId).in('payroll_run_id', runIds)
      : { data: [], error: null }
    if (entriesError) return json({ error: 'Could not load payroll totals: ' + entriesError.message }, 500)
    if (!(await auditPlatformRead(schoolId, 'platform_payroll_summary_viewed', 'payroll_run', runs?.length ?? 0))) return json({ error: 'Payroll summary access could not be audit logged.' }, 500)
    const totals = new Map<string, { staff_count: number; basic_pay: number; allowances: number; deductions: number; net_pay: number; paid_count: number }>()
    for (const entry of entries ?? []) {
      const total = totals.get(entry.payroll_run_id) ?? { staff_count: 0, basic_pay: 0, allowances: 0, deductions: 0, net_pay: 0, paid_count: 0 }
      total.staff_count += 1
      total.basic_pay += Number(entry.basic_pay ?? 0)
      total.allowances += Number(entry.allowances ?? 0)
      total.deductions += Number(entry.deductions ?? 0)
      total.net_pay += Number(entry.net_pay ?? 0)
      if (entry.status === 'paid') total.paid_count += 1
      totals.set(entry.payroll_run_id, total)
    }
    return json({ success: true, payroll_runs: (runs ?? []).map(run => ({
      ...run, ...(totals.get(run.id) ?? { staff_count: 0, basic_pay: 0, allowances: 0, deductions: 0, net_pay: 0, paid_count: 0 }),
    })) })
  }

  if (action === 'list_leave_requests') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: requests, error } = await admin.from('staff_leave_requests')
      .select('id,profile_id,leave_type,starts_on,ends_on,reason,status,review_note,created_at')
      .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(100)
    if (error) return json({ error: 'Could not load leave requests: ' + error.message }, 500)
    const profileIds = [...new Set((requests ?? []).map(row => row.profile_id))]
    const { data: profiles, error: profileError } = profileIds.length
      ? await admin.from('profiles').select('id,full_name,role').eq('school_id', schoolId).in('id', profileIds)
      : { data: [], error: null }
    if (profileError) return json({ error: 'Could not load staff names: ' + profileError.message }, 500)
    const profileMap = new Map((profiles ?? []).map(profile => [profile.id, profile]))
    if (!(await auditPlatformRead(schoolId, 'platform_leave_register_viewed', 'staff_leave_request', requests?.length ?? 0))) return json({ error: 'Leave register access could not be audit logged.' }, 500)
    return json({ success: true, requests: (requests ?? []).map(row => ({ ...row, staff: profileMap.get(row.profile_id) ?? null })) })
  }

  if (action === 'review_leave_request') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    const requestId = typeof body.request_id === 'string' ? body.request_id : ''
    const status = body.status === 'approved' || body.status === 'rejected' ? body.status : ''
    const reviewNote = typeof body.review_note === 'string' ? body.review_note.trim() : ''
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidPattern.test(schoolId) || !uuidPattern.test(requestId)) return json({ error: 'Choose a valid school and leave request.' }, 400)
    if (!status) return json({ error: 'Choose approve or reject.' }, 400)
    if (reviewNote.length > 2000) return json({ error: 'Review note must be 2,000 characters or fewer.' }, 400)
    const { data: pending, error: lookupError } = await admin.from('staff_leave_requests')
      .select('id,profile_id,leave_type,starts_on,ends_on,status')
      .eq('id', requestId).eq('school_id', schoolId).maybeSingle()
    if (lookupError || !pending) return json({ error: 'Leave request was not found in the selected school.' }, 404)
    if (pending.status !== 'pending') return json({ error: 'Only pending leave requests can be reviewed.' }, 409)
    const reviewedAt = new Date().toISOString()
    const { data: updated, error: updateError } = await admin.from('staff_leave_requests')
      .update({ status, reviewed_by: auth.user.id, reviewed_at: reviewedAt, review_note: reviewNote || null })
      .eq('id', requestId).eq('school_id', schoolId).eq('status', 'pending')
      .select('id,status,reviewed_at,review_note').maybeSingle()
    if (updateError || !updated) return json({ error: 'Leave request could not be updated: ' + (updateError?.message ?? 'It may already have been reviewed.') }, 409)
    const { error: auditError } = await admin.from('audit_logs').insert({
      school_id: schoolId, actor_user_id: auth.user.id, action: 'platform_leave_' + status,
      entity_type: 'staff_leave_request', entity_id: requestId,
      details: { profile_id: pending.profile_id, leave_type: pending.leave_type, starts_on: pending.starts_on, ends_on: pending.ends_on, review_note: reviewNote || null, source: 'super_admin_workspace' },
    })
    if (auditError) {
      await admin.from('staff_leave_requests').update({ status: 'pending', reviewed_by: null, reviewed_at: null, review_note: null }).eq('id', requestId).eq('school_id', schoolId).eq('status', status).eq('reviewed_by', auth.user.id)
      return json({ error: 'The review was rolled back because its audit record could not be written.' }, 500)
    }
    return json({ success: true, request: updated })
  }

  if (action === 'list_parent_teacher_conversations') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) return json({ error: 'Choose a valid school.' }, 400)
    const { data: conversations, error } = await admin.from('parent_teacher_conversations')
      .select('id,student_id,parent_profile_id,teacher_profile_id,subject,status,created_at,updated_at')
      .eq('school_id', schoolId).order('updated_at', { ascending: false }).limit(100)
    if (error) return json({ error: 'Could not load parent-teacher conversation register: ' + error.message }, 500)
    const studentIds = [...new Set((conversations ?? []).map(row => row.student_id))]
    const profileIds = [...new Set((conversations ?? []).flatMap(row => [row.parent_profile_id, row.teacher_profile_id]))]
    const conversationIds = (conversations ?? []).map(row => row.id)
    const [studentsResult, profilesResult, messagesResult] = await Promise.all([
      studentIds.length ? admin.from('students').select('id,first_name,last_name,admission_number').eq('school_id', schoolId).in('id', studentIds) : Promise.resolve({ data: [], error: null }),
      profileIds.length ? admin.from('profiles').select('id,full_name,role').eq('school_id', schoolId).in('id', profileIds) : Promise.resolve({ data: [], error: null }),
      conversationIds.length ? admin.from('parent_teacher_messages').select('conversation_id').eq('school_id', schoolId).in('conversation_id', conversationIds).limit(10000) : Promise.resolve({ data: [], error: null }),
    ])
    const failed = [studentsResult, profilesResult, messagesResult].find(result => result.error)
    if (failed?.error) return json({ error: 'Could not load conversation register details: ' + failed.error.message }, 500)
    const studentMap = new Map((studentsResult.data ?? []).map(row => [row.id, row]))
    const profileMap = new Map((profilesResult.data ?? []).map(row => [row.id, row]))
    const messageCounts = new Map<string, number>()
    for (const message of messagesResult.data ?? []) messageCounts.set(message.conversation_id, (messageCounts.get(message.conversation_id) ?? 0) + 1)
    if (!(await auditPlatformRead(schoolId, 'platform_parent_teacher_conversations_viewed', 'parent_teacher_conversation', conversations?.length ?? 0))) return json({ error: 'Conversation register access could not be audit logged.' }, 500)
    return json({ success: true, conversations: (conversations ?? []).map(row => ({
      id: row.id, subject: row.subject, status: row.status, created_at: row.created_at, updated_at: row.updated_at,
      student: studentMap.get(row.student_id) ?? null, parent: profileMap.get(row.parent_profile_id) ?? null,
      teacher: profileMap.get(row.teacher_profile_id) ?? null, message_count: messageCounts.get(row.id) ?? 0,
    })) })
  }

  if (action === 'list_announcements') {
    const schoolId = typeof body.school_id === 'string' ? body.school_id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(schoolId)) {
      return json({ error: 'Choose a valid school.' }, 400)
    }
    const { data, error } = await admin.from('school_announcements')
      .select('id,title,body,audience,status,publish_at,created_at')
      .eq('school_id', schoolId).order('created_at', { ascending: false }).limit(50)
    if (error) return json({ error: 'Could not load school announcements: ' + error.message }, 500)
    if (!(await auditPlatformRead(schoolId, 'platform_announcements_viewed', 'school_announcement', data?.length ?? 0))) return json({ error: 'Announcement access could not be audit logged.' }, 500)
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
