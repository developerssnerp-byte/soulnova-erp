import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const textResponse=(body:string,status=200)=>new Response(body,{status,headers:{'Content-Type':'text/plain; charset=utf-8'}})
function equalBytes(a:Uint8Array,b:Uint8Array){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0}
async function signature(secret:string,body:ArrayBuffer){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const digest=await crypto.subtle.sign('HMAC',key,body)
 return 'sha256='+[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')
}
type MetaWebhookStatus={id?:unknown;status?:unknown;timestamp?:unknown;errors?:Array<{title?:unknown;message?:unknown}>}
type MetaWebhookChange={value?:{statuses?:MetaWebhookStatus[]}}
type MetaWebhookEntry={changes?:MetaWebhookChange[]}
type MetaWebhookPayload={entry?:MetaWebhookEntry[]}

Deno.serve(async request=>{
 const verifyToken=Deno.env.get('WHATSAPP_VERIFY_TOKEN')
 if(request.method==='GET'){
  const url=new URL(request.url)
  const mode=url.searchParams.get('hub.mode')
  const token=url.searchParams.get('hub.verify_token')
  const challenge=url.searchParams.get('hub.challenge')
  if(mode==='subscribe'&&verifyToken&&token===verifyToken&&challenge)return textResponse(challenge)
  return textResponse('Forbidden',403)
 }
 if(request.method!=='POST')return textResponse('Method not allowed',405)
 const appSecret=Deno.env.get('WHATSAPP_APP_SECRET')
 const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!appSecret||!url||!service)return textResponse('Webhook is not configured',503)
 const raw=await request.arrayBuffer()
 const supplied=request.headers.get('x-hub-signature-256')??''
 const expected=await signature(appSecret,raw)
 if(!equalBytes(new TextEncoder().encode(supplied),new TextEncoder().encode(expected)))return textResponse('Invalid signature',401)
 let payload:MetaWebhookPayload
 try{payload=JSON.parse(new TextDecoder().decode(raw)) as MetaWebhookPayload}catch{return textResponse('Invalid JSON',400)}
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
 const statuses:MetaWebhookStatus[]=Array.isArray(payload.entry)?payload.entry.flatMap(entry=>Array.isArray(entry.changes)?entry.changes.flatMap(change=>Array.isArray(change.value?.statuses)?change.value.statuses:[]):[]):[]
 let updated=0
 for(const item of statuses){
  if(typeof item.id!=='string'||typeof item.status!=='string'||!['sent','delivered','read','failed'].includes(item.status))continue
  const timestamp=Number(item.timestamp)
  const at=Number.isFinite(timestamp)&&timestamp>0?new Date(timestamp*1000).toISOString():new Date().toISOString()
  const patch:Record<string,unknown>={status:item.status,updated_at:new Date().toISOString()}
  if(item.status==='delivered')patch.delivered_at=at
  if(item.status==='read')patch.read_at=at
  if(item.status==='failed'){
   const error=item.errors?.[0]
   patch.last_error=typeof error?.title==='string'?error.title:typeof error?.message==='string'?error.message:'Meta reported a delivery failure.'
  }
  let update=admin.from('whatsapp_delivery_logs').update(patch).eq('meta_message_id',item.id)
  if(item.status==='sent'||item.status==='failed')update=update.not('status','in','(delivered,read)')
  else if(item.status==='delivered')update=update.neq('status','read')
  const {data,error}=await update.select('id')
  if(!error)updated+=(data??[]).length
 }
 return new Response(JSON.stringify({received:true,updated}),{headers:{'Content-Type':'application/json'}})
})
