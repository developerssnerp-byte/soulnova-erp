import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://soulnova-erp.onrender.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const phonePattern = /^\+[1-9][0-9]{7,14}$/
const templateEvents = new Set(['result_published','exam_reminder','absence_alert','phone_verification'])

async function hashOtp(pepper: string, schoolId: string, profileId: string, phone: string, code: string) {
  const bytes = new TextEncoder().encode([pepper,schoolId,profileId,phone,code].join(':'))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('')
}
async function sendTemplate(phoneNumberId: string, phone: string, name: string, language: string, params: string[], authentication = false) {
  const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN')
  const version = Deno.env.get('WHATSAPP_GRAPH_VERSION')
  if (!token || !version) throw new Error('WhatsApp Business API secrets are not configured.')
  const response = await fetch('https://graph.facebook.com/' + version + '/' + phoneNumberId + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', recipient_type: 'individual', to: phone,
      type: 'template', template: {
        name, language: { code: language },
        components: authentication
          ? [{ type: 'body', parameters: [{ type: 'text', text: params[0] ?? '' }] }, { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: params[0] ?? '' }] }]
          : (params.length ? [{ type: 'body', parameters: params.map(text=>({type:'text',text})) }] : []),
      },
    }),
  })
  const result = await response.json().catch(()=>({}))
  if (!response.ok) throw new Error(typeof result?.error?.message==='string' ? result.error.message : 'Meta WhatsApp API rejected the message.')
  return typeof result?.messages?.[0]?.id==='string' ? result.messages[0].id : null
}

Deno.serve(async request => {
  if (request.method==='OPTIONS') return new Response('ok',{headers:corsHeaders})
  if (request.method!=='POST') return json({error:'Method not allowed.'},405)
  const authorization=request.headers.get('Authorization')
  const configuredSchedulerSecret=Deno.env.get('WHATSAPP_SCHEDULER_SECRET')??''
  const suppliedSchedulerSecret=request.headers.get('x-soulnova-scheduler-secret')??''
  const constantTimeEqual=(left:string,right:string)=>{
    const a=new TextEncoder().encode(left),b=new TextEncoder().encode(right)
    if(a.length!==b.length)return false
    let diff=0
    for(let i=0;i<a.length;i++)diff|=a[i]^b[i]
    return diff===0
  }
  const schedulerAuthorized=configuredSchedulerSecret.length>=32&&constantTimeEqual(suppliedSchedulerSecret,configuredSchedulerSecret)
  if(!schedulerAuthorized&&!authorization?.startsWith('Bearer '))return json({error:'Sign in to continue.'},401)
  const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if(!url||!anon||!service)return json({error:'WhatsApp service is not configured.'},500)
  let body:Record<string,unknown>
  try{body=await request.json()}catch{return json({error:'Request body must be valid JSON.'},400)}
  const action=typeof body.action==='string'?body.action:''
  if(schedulerAuthorized&&!['dispatch_due','enqueue_exam_reminders'].includes(action))return json({error:'The scheduler can only run notification queue actions.'},403)
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
  let actor:{id:string;role:string;account_status:string;school_id:string|null;phone?:string|null}|null=null
  if(schedulerAuthorized){
    const {data:platformAdmin,error:platformAdminError}=await admin.from('profiles').select('id,role,account_status,school_id,phone').eq('role','super_admin').eq('account_status','active').limit(1).maybeSingle()
    if(platformAdminError||!platformAdmin)return json({error:'No active platform administrator is available for scheduler audit context.'},503)
    actor=platformAdmin
  }else{
    const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization!}},auth:{persistSession:false,autoRefreshToken:false}})
    const {data:auth,error:authError}=await userClient.auth.getUser()
    if(authError||!auth.user)return json({error:'Your session is invalid or expired.'},401)
    const {data:profile,error:actorError}=await admin.from('profiles').select('id,role,account_status,school_id,phone').eq('id',auth.user.id).maybeSingle()
    if(actorError||!profile||profile.account_status!=='active')return json({error:'An active SoulNova profile is required.'},403)
    actor=profile
  }
  const schoolId=typeof body.school_id==='string'?body.school_id:''
  const isSuper=actor.role==='super_admin'
  const canManage=(target:string)=>isSuper||(actor.role==='school_admin'&&actor.school_id===target)||(actor.role==='principal'&&actor.school_id===target)
  const schoolValid=uuid.test(schoolId)

  if(action==='configure_school'){
    if(!isSuper)return json({error:'Only the platform Super Admin can configure WhatsApp Business connections.'},403)
    if(!schoolValid)return json({error:'Choose a valid school.'},400)
    const phoneId=typeof body.phone_number_id==='string'?body.phone_number_id.trim():''
    const businessId=typeof body.business_account_id==='string'?body.business_account_id.trim():''
    const enabled=body.enabled===true
    if(!/^[0-9]{5,30}$/.test(phoneId)||!/^[0-9]{5,30}$/.test(businessId))return json({error:'Enter valid Meta Phone Number ID and WhatsApp Business Account ID values.'},400)
    const {data,error}=await admin.from('whatsapp_school_settings').upsert({school_id:schoolId,phone_number_id:phoneId,business_account_id:businessId,enabled,configured_by:actor.id,updated_at:new Date().toISOString()},{onConflict:'school_id'}).select('school_id,phone_number_id,business_account_id,enabled').single()
    if(error)return json({error:'WhatsApp configuration could not be saved: '+error.message},500)
    const {error:auditError}=await admin.from('audit_logs').insert({school_id:schoolId,actor_user_id:actor.id,action:'whatsapp_business_configured',entity_type:'whatsapp_school_settings',details:{enabled,source:'whatsapp_dispatch'}})
    if(auditError)return json({error:'Configuration saved, but the audit record could not be written. Contact platform support.'},500)
    return json({success:true,settings:data})
  }

  if(action==='get_configuration'){
    if(!schoolValid||!canManage(schoolId))return json({error:'You cannot view WhatsApp settings for this school.'},403)
    const [{data:settings,error:settingsError},{data:templates,error:templatesError}]=await Promise.all([
      admin.from('whatsapp_school_settings').select('school_id,phone_number_id,business_account_id,enabled').eq('school_id',schoolId).maybeSingle(),
      admin.from('whatsapp_message_templates').select('id,event_key,template_name,language_code,approved,active').eq('school_id',schoolId).order('event_key'),
    ])
    if(settingsError||templatesError)return json({error:'Could not load WhatsApp configuration.'},500)
    return json({success:true,settings:settings??null,templates:templates??[]})
  }

  if(action==='save_template'){
    if(!schoolValid||!canManage(schoolId))return json({error:'You cannot manage WhatsApp templates for this school.'},403)
    const eventKey=typeof body.event_key==='string'?body.event_key:''
    const name=typeof body.template_name==='string'?body.template_name.trim():''
    const language=typeof body.language_code==='string'?body.language_code.trim():'en'
    if(!templateEvents.has(eventKey)||! /^[a-z0-9_]{3,512}$/.test(name)||! /^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language))return json({error:'Enter a valid event, approved Meta template name and language code.'},400)
    const approved=isSuper&&body.approved===true
    const {data,error}=await admin.from('whatsapp_message_templates').upsert({school_id:schoolId,event_key:eventKey,template_name:name,language_code:language,approved,active:body.active!==false,updated_by:actor.id,updated_at:new Date().toISOString()},{onConflict:'school_id,event_key,language_code'}).select('id,event_key,template_name,language_code,approved,active').single()
    if(error)return json({error:'Template could not be saved: '+error.message},500)
    const {error:auditError}=await admin.from('audit_logs').insert({school_id:schoolId,actor_user_id:actor.id,action:'whatsapp_template_updated',entity_type:'whatsapp_message_template',entity_id:data.id,details:{event_key:eventKey,template_name:name,approved,active:data.active}})
    if(auditError)return json({error:'Template saved, but audit logging failed.'},500)
    return json({success:true,template:data})
  }

  if(action==='get_parent_consent'){
    if(actor.role!=='parent'||!schoolValid||actor.school_id!==schoolId)return json({error:'Only a parent can view their own notification preferences.'},403)
    const {data,error}=await admin.from('whatsapp_parent_consents').select('consent_status,phone_e164,phone_verified_at,consent_updated_at').eq('school_id',schoolId).eq('profile_id',actor.id).maybeSingle()
    if(error)return json({error:'Could not load WhatsApp preferences.'},500)
    return json({success:true,consent:data?{...data,phone_e164:'••••'+data.phone_e164.slice(-4)}:null})
  }

  if(action==='set_parent_consent'){
    if(actor.role!=='parent'||!schoolValid||actor.school_id!==schoolId)return json({error:'Only the signed-in parent can manage their own notification consent.'},403)
    const requestedPhone=typeof body.phone_e164==='string'?body.phone_e164.trim():''
    const status=body.consent_status==='opted_in'?'opted_in':body.consent_status==='opted_out'?'opted_out':''
    if(!status)return json({error:'Choose opt-in or opt-out.'},400)
    let phone=requestedPhone
    if(status==='opted_out'){
      const {data:existing}=await admin.from('whatsapp_parent_consents').select('phone_e164').eq('school_id',schoolId).eq('profile_id',actor.id).maybeSingle()
      phone=existing?.phone_e164??actor.phone??''
    }
    if(!phonePattern.test(phone))return json({error:'Enter a valid international phone number before opting in.'},400)
    const {data,error}=await admin.from('whatsapp_parent_consents').upsert({
      school_id:schoolId,profile_id:actor.id,phone_e164:phone,consent_status:status,
      phone_verified_at:null,consent_source:'parent_portal',consent_updated_at:new Date().toISOString(),updated_by:actor.id,
    },{onConflict:'school_id,profile_id'}).select('id,consent_status,phone_e164,phone_verified_at').single()
    if(error)return json({error:'Notification consent could not be saved: '+error.message},500)
    const {error:auditError}=await admin.from('audit_logs').insert({school_id:schoolId,actor_user_id:actor.id,action:'whatsapp_parent_'+status,entity_type:'whatsapp_parent_consent',entity_id:data.id,details:{phone_last_four:phone.slice(-4),source:'parent_portal'}})
    if(auditError)return json({error:'Consent saved, but audit logging failed.'},500)
    return json({success:true,consent:data,verification_required:status==='opted_in'})
  }

  if(action==='start_phone_verification'){
    if(actor.role!=='parent'||!schoolValid||actor.school_id!==schoolId)return json({error:'Only the signed-in parent can verify their own phone number.'},403)
    const pepper=Deno.env.get('WHATSAPP_OTP_PEPPER')
    if(!pepper)return json({error:'Phone verification is not configured yet.'},503)
    const [{data:consent},{data:settings},{data:template},{data:recentCode}]=await Promise.all([
      admin.from('whatsapp_parent_consents').select('phone_e164,consent_status').eq('school_id',schoolId).eq('profile_id',actor.id).maybeSingle(),
      admin.from('whatsapp_school_settings').select('phone_number_id,enabled').eq('school_id',schoolId).maybeSingle(),
      admin.from('whatsapp_message_templates').select('template_name,language_code').eq('school_id',schoolId).eq('event_key','phone_verification').eq('active',true).eq('approved',true).maybeSingle(),
      admin.from('whatsapp_phone_verification_codes').select('created_at,consumed_at').eq('school_id',schoolId).eq('profile_id',actor.id).maybeSingle(),
    ])
    if(!consent||consent.consent_status!=='opted_in')return json({error:'Opt in to WhatsApp notifications before verifying your number.'},409)
    if(!settings?.enabled||!template)return json({error:'The school WhatsApp connection or approved verification template is not ready.'},409)
    if(recentCode&&!recentCode.consumed_at&&Date.now()-new Date(recentCode.created_at).getTime()<60_000)return json({error:'Please wait one minute before requesting another verification code.'},429)
    const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0')
    const codeHash=await hashOtp(pepper,schoolId,actor.id,consent.phone_e164,code)
    const expiresAt=new Date(Date.now()+10*60*1000).toISOString()
    const {error:saveError}=await admin.from('whatsapp_phone_verification_codes').upsert({school_id:schoolId,profile_id:actor.id,phone_e164:consent.phone_e164,code_hash:codeHash,expires_at:expiresAt,attempts:0,consumed_at:null,created_at:new Date().toISOString()},{onConflict:'school_id,profile_id'})
    if(saveError)return json({error:'Could not start phone verification.'},500)
    try{await sendTemplate(settings.phone_number_id,consent.phone_e164,template.template_name,template.language_code,[code],true)}
    catch(error){await admin.from('whatsapp_phone_verification_codes').delete().eq('school_id',schoolId).eq('profile_id',actor.id).eq('code_hash',codeHash);return json({error:error instanceof Error?error.message:'WhatsApp verification message failed.'},502)}
    return json({success:true,expires_at:expiresAt,message:'Verification code sent through WhatsApp.'})
  }

  if(action==='confirm_phone_verification'){
    if(actor.role!=='parent'||!schoolValid||actor.school_id!==schoolId)return json({error:'Only the signed-in parent can confirm their own phone number.'},403)
    const code=typeof body.code==='string'?body.code.trim():''
    const pepper=Deno.env.get('WHATSAPP_OTP_PEPPER')
    if(!pepper||!/^[0-9]{6}$/.test(code))return json({error:'Enter the six-digit verification code.'},400)
    const {data:record,error:lookupError}=await admin.from('whatsapp_phone_verification_codes').select('phone_e164,code_hash,expires_at,attempts,consumed_at').eq('school_id',schoolId).eq('profile_id',actor.id).maybeSingle()
    if(lookupError||!record||record.consumed_at||record.attempts>=5||new Date(record.expires_at).getTime()<Date.now())return json({error:'The verification code expired or is no longer available. Request a new code.'},409)
    const candidate=await hashOtp(pepper,schoolId,actor.id,record.phone_e164,code)
    if(candidate!==record.code_hash){
      await admin.from('whatsapp_phone_verification_codes').update({attempts:record.attempts+1}).eq('school_id',schoolId).eq('profile_id',actor.id).eq('attempts',record.attempts)
      return json({error:'The verification code is incorrect.'},400)
    }
    const now=new Date().toISOString()
    const {data:verified,error:verifyError}=await admin.from('whatsapp_parent_consents').update({phone_verified_at:now}).eq('school_id',schoolId).eq('profile_id',actor.id).eq('consent_status','opted_in').eq('phone_e164',record.phone_e164).select('id').maybeSingle()
    if(verifyError||!verified)return json({error:'Phone verification could not be completed. Confirm that you are still opted in.'},409)
    await admin.from('whatsapp_phone_verification_codes').update({consumed_at:now}).eq('school_id',schoolId).eq('profile_id',actor.id)
    const {error:auditError}=await admin.from('audit_logs').insert({school_id:schoolId,actor_user_id:actor.id,action:'whatsapp_parent_phone_verified',entity_type:'whatsapp_parent_consent',entity_id:verified.id,details:{phone_last_four:record.phone_e164.slice(-4),source:'parent_portal'}})
    if(auditError)return json({error:'Phone verified, but the audit record could not be written. Contact school support.'},500)
    return json({success:true,verified_at:now})
  }

  if(action==='enqueue_exam_reminders'){
    if(!isSuper)return json({error:'Only the platform Super Admin can enqueue scheduled exam reminders.'},403)
    const days=Number.isInteger(body.days_ahead)?Number(body.days_ahead):1
    if(days<0||days>30)return json({error:'Reminder window must be from 0 to 30 days.'},400)
    const {data,error}=await admin.rpc('enqueue_whatsapp_exam_reminders',{p_days:days})
    if(error)return json({error:'Exam reminders could not be queued: '+error.message},500)
    return json({success:true,queued:Number(data??0)})
  }

  if(action==='dispatch_due'){
    if(!isSuper)return json({error:'Only the platform Super Admin can run the WhatsApp dispatch worker.'},403)
    if(!Deno.env.get('WHATSAPP_ACCESS_TOKEN')||!Deno.env.get('WHATSAPP_GRAPH_VERSION'))return json({error:'Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_GRAPH_VERSION in Supabase Edge Function secrets.'},503)
    const staleBefore=new Date(Date.now()-10*60*1000).toISOString()
    await admin.from('whatsapp_delivery_logs').update({status:'queued',next_attempt_at:new Date().toISOString(),last_error:'Recovered a stale dispatch lease.',updated_at:new Date().toISOString()}).eq('status','sending').lt('updated_at',staleBefore)
    const {error:reminderError}=await admin.rpc('enqueue_whatsapp_exam_reminders',{p_days:1})
    if(reminderError)return json({error:'Upcoming exam reminders could not be queued: '+reminderError.message},500)
    const {data:queue,error}=await admin.from('whatsapp_delivery_logs').select('id,school_id,recipient_profile_id,event_key,event_ref,phone_e164,template_name,language_code,template_params,attempt_count').eq('status','queued').lte('next_attempt_at',new Date().toISOString()).order('created_at').limit(50)
    if(error)return json({error:'Could not load WhatsApp delivery queue: '+error.message},500)
    let sent=0,failed=0,skipped=0
    for(const item of queue??[]){
      const {data:claimed}=await admin.from('whatsapp_delivery_logs').update({status:'sending',attempt_count:item.attempt_count+1,updated_at:new Date().toISOString()}).eq('id',item.id).eq('status','queued').select('id').maybeSingle()
      if(!claimed)continue
      const [{data:settings},{data:consent},{data:template}]=await Promise.all([
        admin.from('whatsapp_school_settings').select('phone_number_id,enabled').eq('school_id',item.school_id).maybeSingle(),
        admin.from('whatsapp_parent_consents').select('phone_e164,consent_status,phone_verified_at').eq('school_id',item.school_id).eq('profile_id',item.recipient_profile_id).maybeSingle(),
        admin.from('whatsapp_message_templates').select('id').eq('school_id',item.school_id).eq('event_key',item.event_key).eq('template_name',item.template_name).eq('language_code',item.language_code).eq('active',true).eq('approved',true).maybeSingle(),
      ])
      if(!settings?.enabled||!consent||consent.consent_status!=='opted_in'||!consent.phone_verified_at||consent.phone_e164!==item.phone_e164||!template){
        await admin.from('whatsapp_delivery_logs').update({status:'skipped',last_error:'School connection, approved template or verified parent consent is no longer active.',updated_at:new Date().toISOString()}).eq('id',item.id)
        skipped++;continue
      }
      try{
        const params=Array.isArray(item.template_params)?item.template_params.map((value:unknown)=>String(value??'')):[]
        const messageId=await sendTemplate(settings.phone_number_id,item.phone_e164,item.template_name,item.language_code,params)
        await admin.from('whatsapp_delivery_logs').update({status:'sent',meta_message_id:messageId,sent_at:new Date().toISOString(),last_error:null,updated_at:new Date().toISOString()}).eq('id',item.id)
        sent++
      }catch(error){
        const attempts=item.attempt_count+1
        const retry=attempts<5
        const delay=Math.min(3600,60*Math.pow(2,attempts-1))
        await admin.from('whatsapp_delivery_logs').update({
          status:retry?'queued':'failed',next_attempt_at:new Date(Date.now()+delay*1000).toISOString(),
          last_error:(error instanceof Error?error.message:'WhatsApp delivery failed.').slice(0,1000),updated_at:new Date().toISOString(),
        }).eq('id',item.id)
        failed++
      }
    }
    return json({success:true,processed:(queue??[]).length,sent,failed,skipped})
  }

  if(action==='list_delivery_logs'){
    if(!schoolValid||!canManage(schoolId))return json({error:'You cannot view WhatsApp delivery logs for this school.'},403)
    const {data,error}=await admin.from('whatsapp_delivery_logs').select('id,event_key,phone_e164,template_name,status,attempt_count,meta_message_id,last_error,sent_at,delivered_at,read_at,created_at').eq('school_id',schoolId).order('created_at',{ascending:false}).limit(200)
    if(error)return json({error:'Could not load delivery logs: '+error.message},500)
    return json({success:true,logs:(data??[]).map(row=>({...row,phone_e164:'••••'+row.phone_e164.slice(-4)}))})
  }

  return json({error:'Unsupported WhatsApp action.'},400)
})
