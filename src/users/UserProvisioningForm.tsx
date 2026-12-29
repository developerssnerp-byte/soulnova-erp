import {useEffect,useState} from 'react'
import type {FormEvent} from 'react'
import {MailPlus,UserPlus} from 'lucide-react'
import {supabase} from '../lib/supabase'
type School={id:string;official_name:string;display_name:string|null;school_status:string}
type Props={schoolId?:string|null;actorRole:string;superAdmin?:boolean;onCreated:()=>void;onCancel:()=>void}
const allRoles=['super_admin','school_admin','principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager']
const schoolAdminRoles=['principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager']
const principalRoles=['teacher','student','parent']
export default function UserProvisioningForm({schoolId=null,actorRole,superAdmin=false,onCreated,onCancel}:Props){
 const [schools,setSchools]=useState<School[]>([]),[selectedSchool,setSelectedSchool]=useState(schoolId??'')
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState(''),[role,setRole]=useState(superAdmin?'school_admin':actorRole==='principal'?'teacher':'teacher')
 const [loading,setLoading]=useState(false),[error,setError]=useState('')
 const roleOptions=superAdmin?allRoles:actorRole==='principal'?principalRoles:actorRole==='school_admin'?schoolAdminRoles:[]
 useEffect(()=>{if(!superAdmin||!supabase)return;supabase.from('schools').select('id,official_name,display_name,school_status').order('official_name').then(({data,error:e})=>{if(e)setError(e.message);else{setSchools((data??[]) as School[]);if(data?.length)setSelectedSchool(current=>current||data[0].id)}})},[superAdmin])
 async function submit(e:FormEvent){e.preventDefault();if(!supabase)return;setLoading(true);setError('');const targetSchool=role==='super_admin'?null:superAdmin?selectedSchool:schoolId
 const {data,error:invokeError}=await supabase.functions.invoke('provision-user',{body:{email:email.trim(),full_name:name.trim(),phone:phone.trim(),role,school_id:targetSchool}})
 setLoading(false)
 if(invokeError){setError(invokeError.message);return}
 if(data?.error){setError(data.error);return}
 setName('');setEmail('');setPhone('');setError('');onCreated()
 }
 return <form className="user-provision-form" onSubmit={submit}><div className="panel-heading"><div><h2><UserPlus size={17}/> Invite a user</h2><p>An invitation email is sent; the account remains pending until activated.</p></div><button type="button" className="text-button" onClick={onCancel}>Cancel</button></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}
 <div className="admission-form"><label className="wizard-field">Full name<input required value={name} onChange={e=>setName(e.target.value)}/></label><label className="wizard-field">Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="wizard-field">Phone number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label><label className="wizard-field">Role<select required value={role} onChange={e=>setRole(e.target.value)}>{roleOptions.map(r=><option key={r} value={r}>{r.replace('_',' ')}</option>)}</select></label>
 {superAdmin&&role!=='super_admin'&&<label className="wizard-field">School<select required value={selectedSchool} onChange={e=>setSelectedSchool(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.display_name||s.official_name} — {s.school_status}</option>)}</select></label>}
 <div className="admission-form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancel</button><button className="primary-button" disabled={loading||!roleOptions.length||(superAdmin&&role!=='super_admin'&&!selectedSchool)}><MailPlus size={15}/>{loading?'Sending invitation…':'Send invitation'}</button></div></div>
 </form>
}
