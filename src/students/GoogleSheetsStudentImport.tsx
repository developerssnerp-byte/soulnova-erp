import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, FileSpreadsheet, RefreshCw, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase'

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: { initTokenClient: (config: { client_id: string; scope: string; callback: (response: { access_token?: string; error?: string }) => void }) => { requestAccessToken: () => void } } } }
  }
}
type Year={id:string;name:string}
type ClassOption={id:string;name:string}
type Section={id:string;name:string;class_id:string}
type ImportRow={admission_number:string;first_name:string;last_name:string;date_of_birth:string;gender:string;email:string;phone:string;address:string;guardian_name:string;guardian_phone:string;admission_date:string;roll_number:string}
const headers: (keyof ImportRow)[]=['admission_number','first_name','last_name','date_of_birth','gender','email','phone','address','guardian_name','guardian_phone','admission_date','roll_number']
const clientId=import.meta.env.VITE_GOOGLE_CLIENT_ID as string|undefined
function parseSheetId(value:string){return value.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1]??value.trim()}
function cell(row:string[],index:number){return (row[index]??'').trim()}
export default function GoogleSheetsStudentImport({schoolId,onComplete,onClose}:{schoolId:string;onComplete:()=>void;onClose:()=>void}){
 const [sheetUrl,setSheetUrl]=useState(''),[tab,setTab]=useState(''),[token,setToken]=useState(''),[rows,setRows]=useState<ImportRow[]>([])
 const [years,setYears]=useState<Year[]>([]),[classes,setClasses]=useState<ClassOption[]>([]),[sections,setSections]=useState<Section[]>([])
 const [yearId,setYearId]=useState(''),[classId,setClassId]=useState(''),[sectionId,setSectionId]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[done,setDone]=useState(false)
 useEffect(()=>{if(!supabase)return;void Promise.all([
  supabase.from('academic_years').select('id,name').eq('school_id',schoolId).order('starts_on',{ascending:false}),
  supabase.from('classes').select('id,name').eq('school_id',schoolId).order('sort_order').order('name')
 ]).then(([y,c])=>{if(y.error||c.error){setError(y.error?.message??c.error?.message??'Could not load school setup.');return}setYears(y.data??[]);setClasses(c.data??[]);setYearId(y.data?.find(x=>(x as Year&{is_current?:boolean}).is_current)?.id??y.data?.[0]?.id??'')})},[schoolId])
 useEffect(()=>{if(!supabase||!classId){setSections([]);setSectionId('');return}void supabase.from('sections').select('id,name,class_id').eq('school_id',schoolId).eq('class_id',classId).order('name').then(({data,error:e})=>{if(e)setError(e.message);else setSections(data??[])})},[schoolId,classId])
 function connectGoogle(){setError('');if(!clientId){setError('Google Sheets connection is not configured yet. Add VITE_GOOGLE_CLIENT_ID to the app environment.');return}
  const start=()=>{const client=window.google?.accounts?.oauth2?.initTokenClient({client_id:clientId,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',callback:r=>{if(r.error||!r.access_token){setError(r.error??'Google authorization failed.');return}setToken(r.access_token)}});if(client)client.requestAccessToken();else setError('Google sign-in could not be loaded. Refresh and try again.')}
  if(window.google?.accounts?.oauth2){start();return}
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=start;script.onerror=()=>setError('Google sign-in could not be loaded.');document.head.appendChild(script)
 }
 async function loadSheet(){setBusy(true);setError('');setMessage('');try{
  if(!token)throw new Error('Connect your Google account first.')
  const id=parseSheetId(sheetUrl);if(!id)throw new Error('Enter a Google Sheets URL or spreadsheet ID.')
  const range=tab.trim()?encodeURIComponent("'"+tab.trim().replace(/'/g,"''")+"'!A:Z"):'A:Z'
  const response=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${range}`,{headers:{Authorization:`Bearer ${token}`}})
  const payload=await response.json();if(!response.ok)throw new Error(payload.error?.message??'Could not read this spreadsheet. Check access and tab name.')
  const values=(payload.values??[]) as string[][];if(values.length<2)throw new Error('The selected sheet has no student rows.')
  const normalized=values[0].map(x=>String(x??'').trim().toLowerCase().replace(/[\s-]+/g,'_'))
  const missing=['admission_number','first_name'].filter(h=>!normalized.includes(h));if(missing.length)throw new Error(`Missing required column(s): ${missing.join(', ')}`)
  const parsed=values.slice(1).filter(r=>r.some(v=>String(v??'').trim())).map(r=>Object.fromEntries(headers.map(h=>[h,cell(r,normalized.indexOf(h))])) as ImportRow)
  if(parsed.length>500)throw new Error('This import contains more than 500 students. Split the spreadsheet into smaller batches of 500 or fewer.')
  const seen=new Set<string>();const duplicates:string[]=[]
  parsed.forEach((r,i)=>{const key=r.admission_number.toLowerCase();if(!key||!r.first_name)duplicates.push(`Row ${i+2}: admission number and first name are required.`);else if(seen.has(key))duplicates.push(`Row ${i+2}: duplicate admission number ${r.admission_number} in sheet.`);seen.add(key)})
  if(duplicates.length)throw new Error(duplicates.slice(0,8).join(' ') +(duplicates.length>8?` And ${duplicates.length-8} more issue(s).`:''))
  setRows(parsed);setMessage(`${parsed.length} student row(s) ready to review.`)
 }catch(e){setRows([]);setError(e instanceof Error?e.message:'Could not load spreadsheet.')}finally{setBusy(false)}}
 const valid=useMemo(()=>Boolean(rows.length&&yearId&&classId&&supabase),[rows.length,yearId,classId])
 async function importRows(){if(!supabase||!valid)return;setBusy(true);setError('');setMessage('')
  try{
   const admissionNumbers=rows.map(r=>r.admission_number)
   const {data:existing,error:checkError}=await supabase.from('students').select('admission_number').eq('school_id',schoolId).in('admission_number',admissionNumbers)
   if(checkError)throw checkError
   const existingSet=new Set((existing??[]).map(x=>x.admission_number.toLowerCase()))
   const duplicates=rows.filter(r=>existingSet.has(r.admission_number.toLowerCase()))
   if(duplicates.length)throw new Error(`${duplicates.length} admission number(s) already exist in this school: ${duplicates.slice(0,5).map(x=>x.admission_number).join(', ')}. Remove or correct them in the sheet and reload.`)
   let imported=0
   for(let i=0;i<rows.length;i+=50){
    const chunk=rows.slice(i,i+50)
    const records=chunk.map(r=>({school_id:schoolId,admission_number:r.admission_number,first_name:r.first_name,last_name:r.last_name||null,date_of_birth:r.date_of_birth||null,gender:r.gender||null,email:r.email||null,phone:r.phone||null,address:r.address||null,guardian_name:r.guardian_name||null,guardian_phone:r.guardian_phone||null,admission_date:r.admission_date||undefined}))
    const {data:created,error:createError}=await supabase.from('students').insert(records).select('id,admission_number')
    if(createError)throw new Error(`Student insert stopped after ${imported} row(s): ${createError.message}`)
    const rollByAdmission=new Map(chunk.map(r=>[r.admission_number,r.roll_number]))
    const enrollments=(created??[]).map(s=>({school_id:schoolId,student_id:s.id,academic_year_id:yearId,class_id:classId,section_id:sectionId||null,roll_number:rollByAdmission.get(s.admission_number)||null}))
    const {error:enrollError}=await supabase.from('student_enrollments').insert(enrollments)
    if(enrollError)throw new Error(`Students created: ${imported+created!.length}. Enrollment stopped: ${enrollError.message}. Contact your administrator before retrying to avoid duplicates.`)
    imported+=created?.length??0
   }
   setDone(true);setMessage(`Successfully imported and enrolled ${imported} students.`);onComplete()
  }catch(e){setError(e instanceof Error?e.message:'Import failed.')}finally{setBusy(false)}
 }
 return <section className="panel admissions-panel"><div className="panel-heading"><div><h2><FileSpreadsheet size={19} style={{verticalAlign:'middle',marginRight:8}}/>Google Sheets bulk import</h2><p>Import student records into this school after reviewing the spreadsheet.</p></div><button className="secondary-button" onClick={onClose}>Close</button></div>
 {error&&<div className="wizard-error" role="alert"><AlertCircle size={16}/> {error}</div>}{message&&<div className="empty-state" role="status">{done?<CheckCircle2 size={17}/>:null} {message}</div>}
 <div className="admission-form">
 <div className="wizard-field"><span>1. Google account</span><button type="button" className="secondary-button" onClick={connectGoogle}>{token?'Google account connected':'Connect Google account'}</button><small>Read-only spreadsheet access. SoulNova never asks for your Google password.</small></div>
 <label className="wizard-field">2. Spreadsheet URL or ID<input value={sheetUrl} onChange={e=>setSheetUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…"/></label>
 <label className="wizard-field">Sheet tab name (optional)<input value={tab} onChange={e=>setTab(e.target.value)} placeholder="e.g. Students (leave blank for default tab)"/></label>
 <div className="admission-form-actions"><button type="button" className="primary-button" disabled={!token||!sheetUrl||busy} onClick={()=>void loadSheet()}><RefreshCw size={15}/> {busy?'Please wait…':'Load & validate sheet'}</button></div>
 </div>
 {rows.length>0&&<><div className="panel-heading"><div><h3>3. Review {rows.length} student rows</h3><p>Required columns: admission_number, first_name. Optional columns: last_name, date_of_birth, gender, email, phone, address, guardian_name, guardian_phone, admission_date, roll_number.</p></div></div>
 <div className="admission-form"><label className="wizard-field">Academic year<select value={yearId} onChange={e=>setYearId(e.target.value)}><option value="">Select academic year</option>{years.map(y=><option key={y.id} value={y.id}>{y.name}</option>)}</select></label><label className="wizard-field">Class<select value={classId} onChange={e=>setClassId(e.target.value)}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="wizard-field">Section<select value={sectionId} onChange={e=>setSectionId(e.target.value)}><option value="">No section</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
 <div className="table-scroll"><table><thead><tr><th>ADMISSION NO.</th><th>STUDENT</th><th>GUARDIAN</th><th>ROLL NO.</th></tr></thead><tbody>{rows.slice(0,8).map(r=><tr key={r.admission_number}><td>{r.admission_number}</td><td>{r.first_name} {r.last_name}</td><td>{r.guardian_name||'—'}<br/>{r.guardian_phone}</td><td>{r.roll_number||'—'}</td></tr>)}</tbody></table></div><p className="empty-state">Showing first {Math.min(8,rows.length)} of {rows.length} rows. Imports are school-scoped and duplicate admission numbers are blocked.</p>
 <div className="admission-form-actions"><button className="primary-button" disabled={!valid||busy} onClick={()=>void importRows()}><Upload size={15}/> {busy?'Importing…':`Confirm import of ${rows.length} students`}</button></div></>}
 <p className="empty-state">Keep student spreadsheets private. The Google account must have access to the sheet. Importing creates student records and enrollments; it does not overwrite existing records. Maximum 500 rows per import.</p></section>
}
