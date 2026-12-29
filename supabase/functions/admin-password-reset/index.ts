import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders={'Access-Control-Allow-Origin':Deno.env.get('APP_ORIGIN')??'https://soulnova-erp.onrender.com','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders})
 if(req.method!=='POST')return json({error:'Method not allowed.'},405)
 const bearer=req.headers.get('Authorization')
 if(!bearer?.startsWith('Bearer '))return json({error:'Sign in to continue.'},401)
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!anon||!secret)return json({error:'Password administration is not configured.'},500)
 const caller=createClient(url,anon,{global:{headers:{Authorization:bearer}},auth:{persistSession:false,autoRefreshToken:false}})
 const {data:auth,error:authError}=await caller.auth.getUser()
 if(authError||!auth.user)return json({error:'Your session is invalid or expired.'},401)
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data:actor,error:actorError}=await admin.from('profiles').select('id,role,school_id,account_status').eq('id',auth.user.id).maybeSingle()
 if(actorError||!actor||actor.account_status!=='active'||!['super_admin','school_admin','principal'].includes(actor.role))return json({error:'Your role cannot send account password resets.'},403)
 let body:Record<string,unknown>
 try{body=await req.json()}catch{return json({error:'Request body must be valid JSON.'},400)}
 const targetId=typeof body.user_id==='string'?body.user_id:''
 if(!uuid.test(targetId))return json({error:'Choose a valid account.'},400)
 const {data:target,error:targetError}=await admin.from('profiles').select('id,role,school_id,account_status').eq('id',targetId).maybeSingle()
 if(targetError||!target)return json({error:'Account was not found.'},404)
 if(target.id===actor.id)return json({error:'Use Forgot Password on the login screen to reset your own password.'},400)
 if(actor.role!=='super_admin'){
   if(!actor.school_id||target.school_id!==actor.school_id)return json({error:'You can only manage accounts in your own school.'},403)
   const allowed=actor.role==='school_admin'
     ? ['principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager'].includes(target.role)
     : ['teacher','student','parent'].includes(target.role)
   if(!allowed)return json({error:'Your role cannot reset this account.'},403)
 }
 if(target.account_status!=='active')return json({error:'Only active accounts can receive password reset links. Resend the invitation for pending accounts.'},409)
 const {data:userResult,error:userError}=await admin.auth.admin.getUserById(targetId)
 const email=userResult.user?.email
 if(userError||!email)return json({error:'The account has no recoverable email address.'},404)
 const redirectTo=Deno.env.get('APP_URL')??'https://soulnova-erp.onrender.com/?password=update'
 const {data:audit,error:auditError}=await admin.from('audit_logs').insert({
   school_id:target.school_id,actor_user_id:actor.id,action:'user.password_reset_requested',
   entity_type:'profile',entity_id:target.id,details:{target_role:target.role,delivery:'email',requested_by_role:actor.role},
 }).select('id').single()
 if(auditError||!audit)return json({error:'The password reset could not proceed because its audit record could not be created.'},500)
 const {error:sendError}=await admin.auth.resetPasswordForEmail(email,{redirectTo})
 if(sendError){await admin.from('audit_logs').delete().eq('id',audit.id);return json({error:'Could not send the reset email: '+sendError.message},502)}
 return json({success:true,message:'A secure password reset email has been requested for this account.'})
})
