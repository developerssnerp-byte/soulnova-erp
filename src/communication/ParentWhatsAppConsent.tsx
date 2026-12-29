import {useCallback,useEffect,useState} from 'react'
import {CheckCircle2,MessageCircle,ShieldCheck} from 'lucide-react'
import {supabase} from '../lib/supabase'
async function invokeWhatsAppParent(body:Record<string,unknown>){if(!supabase)throw new Error('Supabase is not configured.');const {data,error}=await supabase.functions.invoke('whatsapp-dispatch',{body});if(error)throw new Error(error.message);if(data?.error)throw new Error(data.error);return data}
type Consent={consent_status:'opted_in'|'opted_out';phone_e164:string;phone_verified_at:string|null;consent_updated_at:string}
export default function ParentWhatsAppConsent({schoolId}:{schoolId:string}){
 const [consent,setConsent]=useState<Consent|null>(null),[phone,setPhone]=useState(''),[code,setCode]=useState('')
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const load=useCallback(async()=>{setLoading(true);setError('');try{const data=await invokeWhatsAppParent({action:'get_parent_consent',school_id:schoolId});setConsent(data.consent??null)}catch(e){setError(e instanceof Error?e.message:'Could not load notification preferences.')}setLoading(false)},[schoolId])
 useEffect(()=>{void load()},[load])
 async function enable(){setSaving(true);setError('');setNotice('');try{await invokeWhatsAppParent({action:'set_parent_consent',school_id:schoolId,phone_e164:phone.trim(),consent_status:'opted_in'});await load();await invokeWhatsAppParent({action:'start_phone_verification',school_id:schoolId});setNotice('Consent saved. A six-digit verification code has been sent to your WhatsApp number.');await load()}catch(e){setError(e instanceof Error?e.message:'Could not enable WhatsApp notifications.')}setSaving(false)}
 async function verify(){setSaving(true);setError('');setNotice('');try{await invokeWhatsAppParent({action:'confirm_phone_verification',school_id:schoolId,code});setCode('');setNotice('Your WhatsApp number is verified and notifications are enabled.');await load()}catch(e){setError(e instanceof Error?e.message:'Phone verification failed.')}setSaving(false)}
 async function resend(){setSaving(true);setError('');setNotice('');try{await invokeWhatsAppParent({action:'start_phone_verification',school_id:schoolId});setNotice('A new verification code has been sent.')}catch(e){setError(e instanceof Error?e.message:'Could not resend verification code.')}setSaving(false)}
 async function optOut(){setSaving(true);setError('');setNotice('');try{await invokeWhatsAppParent({action:'set_parent_consent',school_id:schoolId,consent_status:'opted_out'});setCode('');setNotice('You have opted out of WhatsApp notifications.');await load()}catch(e){setError(e instanceof Error?e.message:'Could not update notification preference.')}setSaving(false)}
 return <section className="panel admissions-panel" style={{marginTop:16}}>
  <div className="panel-heading"><div><h2><MessageCircle size={17}/> WhatsApp parent alerts</h2><p>Choose whether this parent account may receive school alerts for linked children.</p></div>{consent?.consent_status==='opted_in'&&consent.phone_verified_at?<span className="status-pill active"><i/> Verified</span>:<span className="plan-pill">Consent required</span>}</div>
  {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
  {loading?<div className="empty-state">Loading notification preferences…</div>:!consent||consent.consent_status==='opted_out'?<>
   <label className="wizard-field">WhatsApp number in international format<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+919876543210" inputMode="tel" autoComplete="tel"/></label>
   <p className="directory-note">Opting in is optional. A verification code is required before any messages are sent. You can opt out at any time.</p>
   <button className="primary-button" disabled={saving||!phone.trim()} onClick={()=>void enable()}><ShieldCheck size={15}/> Opt in and verify number</button>
  </>:!consent.phone_verified_at?<>
   <p className="directory-note">A verification code was sent to {consent.phone_e164}. Messages remain disabled until the number is verified.</p>
   <label className="wizard-field">Six-digit verification code<input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000"/></label>
   <div className="admissions-actions"><button className="primary-button" disabled={saving||code.length!==6} onClick={()=>void verify()}><CheckCircle2 size={15}/> Verify number</button><button className="secondary-button" disabled={saving} onClick={()=>void resend()}>Resend code</button><button className="secondary-button" disabled={saving} onClick={()=>void optOut()}>Opt out</button></div>
  </>:<>
   <p className="directory-note">Verified number: {consent.phone_e164}. You are opted in to approved school exam-result, exam-reminder and absence notifications.</p>
   <button className="secondary-button" disabled={saving} onClick={()=>void optOut()}>Opt out of WhatsApp alerts</button>
  </>}
 </section>
}
