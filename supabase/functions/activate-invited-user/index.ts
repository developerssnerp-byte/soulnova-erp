import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://soulnova-erp.onrender.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}})

Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders})
  if(req.method!=='POST')return json({error:'Method not allowed.'},405)
  const authorization=req.headers.get('Authorization')
  if(!authorization?.startsWith('Bearer '))return json({error:'Sign in to activate your invitation.'},401)
  const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if(!url||!anon||!service)return json({error:'Account activation is not configured.'},500)
  const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})
  const {data:auth,error:authError}=await userClient.auth.getUser()
  if(authError||!auth.user)return json({error:'Your invitation session is invalid or expired. Open the latest invitation email.'},401)
  if(!auth.user.email_confirmed_at)return json({error:'Verify your email using the invitation link before activating your account.'},403)
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:profile,error:profileError}=await admin.from('profiles').select('id,role,school_id,account_status').eq('id',auth.user.id).maybeSingle()
  if(profileError||!profile)return json({error:'Your invited account profile was not found.'},404)
  if(profile.account_status==='active')return json({success:true,status:'active'})
  if(profile.account_status!=='invitation_pending')return json({error:'This account is not awaiting invitation activation.'},403)
  const {error:updateError}=await admin.from('profiles').update({account_status:'active'}).eq('id',auth.user.id).eq('account_status','invitation_pending')
  if(updateError)return json({error:'Could not activate your account: '+updateError.message},500)
  const {error:auditError}=await admin.from('audit_logs').insert({
    school_id:profile.school_id,actor_user_id:auth.user.id,action:'user.invitation_accepted',
    entity_type:'profile',entity_id:auth.user.id,details:{role:profile.role,source:'verified_invitation'},
  })
  if(auditError){
    await admin.from('profiles').update({account_status:'invitation_pending'}).eq('id',auth.user.id).eq('account_status','active')
    return json({error:'Activation was rolled back because the audit record could not be written.'},500)
  }
  return json({success:true,status:'active'})
})
