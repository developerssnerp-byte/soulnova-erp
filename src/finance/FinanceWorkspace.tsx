import {useCallback,useEffect,useMemo,useState} from 'react'
import type {FormEvent} from 'react'
import {Plus,RefreshCw,WalletCards} from 'lucide-react'
import {supabase} from '../lib/supabase'
type Student={id:string;admission_number:string;first_name:string;last_name:string|null}
type Year={id:string;name:string}
type Invoice={id:string;invoice_number:string;student_id:string;title:string;amount:number;due_date:string;status:string}
type Payment={id:string;invoice_id:string;amount:number;payment_method:string;paid_at:string}
export default function FinanceWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}){
 const [invoices,setInvoices]=useState<Invoice[]>([]),[payments,setPayments]=useState<Payment[]>([]),[students,setStudents]=useState<Student[]>([]),[years,setYears]=useState<Year[]>([])
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [showInvoice,setShowInvoice]=useState(false),[payInvoice,setPayInvoice]=useState<Invoice|null>(null),[query,setQuery]=useState('')
 const [form,setForm]=useState({student:'',year:'',number:'',title:'',amount:'',due:''}),[payment,setPayment]=useState({amount:'',method:'upi',reference:''})
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [i,p,s,y]=await Promise.all([
   supabase.from('fee_invoices').select('id,invoice_number,student_id,title,amount,due_date,status').eq('school_id',schoolId).order('created_at',{ascending:false}).limit(500),
   supabase.from('fee_payments').select('id,invoice_id,amount,payment_method,paid_at').eq('school_id',schoolId).order('paid_at',{ascending:false}).limit(1000),
   supabase.from('students').select('id,admission_number,first_name,last_name').eq('school_id',schoolId).order('first_name').limit(1000),
   supabase.from('academic_years').select('id,name').eq('school_id',schoolId).order('starts_on',{ascending:false})
  ])
  const failed=[i,p,s,y].find(x=>x.error)
  if(failed?.error)setError(failed.error.message)
  else{setInvoices((i.data??[]) as Invoice[]);setPayments((p.data??[]) as Payment[]);setStudents((s.data??[]) as Student[]);setYears((y.data??[]) as Year[])}
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])
 const paidByInvoice=useMemo(()=>{const m:Record<string,number>={};payments.forEach(p=>m[p.invoice_id]=(m[p.invoice_id]||0)+Number(p.amount));return m},[payments])
 const filtered=invoices.filter(i=>{const s=students.find(x=>x.id===i.student_id);return `${i.invoice_number} ${i.title} ${s?.first_name??''} ${s?.last_name??''} ${s?.admission_number??''}`.toLowerCase().includes(query.toLowerCase())})
 const total= invoices.reduce((n,i)=>n+Number(i.amount),0),collected=payments.reduce((n,p)=>n+Number(p.amount),0)
 async function createInvoice(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('');setNotice('')
  const {data:auth}=await supabase.auth.getUser()
  const {error:e2}=await supabase.from('fee_invoices').insert({school_id:schoolId,student_id:form.student,academic_year_id:form.year,invoice_number:form.number.trim(),title:form.title.trim(),amount:Number(form.amount),due_date:form.due,status:'issued',created_by:auth.user?.id??null})
  setSaving(false);if(e2){setError(e2.message);return}
  setShowInvoice(false);setForm({student:'',year:'',number:'',title:'',amount:'',due:''});setNotice('Invoice created.');await load()
 }
 async function receivePayment(e:FormEvent){
  e.preventDefault();if(!supabase||!payInvoice)return
  setSaving(true);setError('');setNotice('')
  const {data:auth}=await supabase.auth.getUser()
  const {error:e2}=await supabase.from('fee_payments').insert({school_id:schoolId,invoice_id:payInvoice.id,amount:Number(payment.amount),payment_method:payment.method,reference_number:payment.reference.trim()||null,received_by:auth.user?.id??null})
  setSaving(false);if(e2){setError(e2.message);return}
  setPayInvoice(null);setPayment({amount:'',method:'upi',reference:''});setNotice('Payment recorded and invoice balance updated.');await load()
 }
 return <main className="admissions-shell"><header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • SCHOOL FINANCE</div><h1>Fees & payments</h1><p>Welcome, {fullName}. Manage student invoices and payment receipts.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
 <section className="admissions-metrics"><article className="metric-card"><span>Invoices issued</span><strong>{invoices.length}</strong></article><article className="metric-card"><span>Total billed</span><strong>₹{total.toLocaleString('en-IN',{maximumFractionDigits:2})}</strong></article><article className="metric-card"><span>Collected</span><strong>₹{collected.toLocaleString('en-IN',{maximumFractionDigits:2})}</strong></article><article className="metric-card"><span>Outstanding</span><strong>₹{Math.max(0,total-collected).toLocaleString('en-IN',{maximumFractionDigits:2})}</strong></article></section>
 <section className="panel admissions-panel"><div className="panel-heading"><div><h2><WalletCards size={17}/> Fee invoices</h2><p>Payment ledger is protected by school-scoped database policies.</p></div><button className="primary-button" onClick={()=>setShowInvoice(v=>!v)}><Plus size={15}/> Create invoice</button></div>
 {error&&<div className="wizard-error" role="alert">{error}</div>}{notice&&<div className="academic-notice" role="status">{notice}</div>}
 {showInvoice&&<form className="admission-form" onSubmit={createInvoice}><label className="wizard-field">Student<select required value={form.student} onChange={e=>setForm({...form,student:e.target.value})}><option value="">Select student</option>{students.map(s=><option key={s.id} value={s.id}>{s.admission_number} — {s.first_name} {s.last_name??''}</option>)}</select></label><label className="wizard-field">Academic year<select required value={form.year} onChange={e=>setForm({...form,year:e.target.value})}><option value="">Select year</option>{years.map(y=><option key={y.id} value={y.id}>{y.name}</option>)}</select></label><label className="wizard-field">Invoice number<input required value={form.number} onChange={e=>setForm({...form,number:e.target.value})}/></label><label className="wizard-field">Fee description<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Tuition fee"/></label><label className="wizard-field">Amount (₹)<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></label><label className="wizard-field">Due date<input required type="date" value={form.due} onChange={e=>setForm({...form,due:e.target.value})}/></label><div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setShowInvoice(false)}>Cancel</button><button className="primary-button" disabled={saving||!students.length||!years.length}>{saving?'Saving…':'Create invoice'}</button></div></form>}
 {payInvoice&&<form className="admission-form" onSubmit={receivePayment}><div className="finance-payment-title">Record payment for {payInvoice.invoice_number} — balance ₹{(Number(payInvoice.amount)-(paidByInvoice[payInvoice.id]||0)).toLocaleString('en-IN')}</div><label className="wizard-field">Payment amount (₹)<input required type="number" min="0.01" max={Number(payInvoice.amount)-(paidByInvoice[payInvoice.id]||0)} step="0.01" value={payment.amount} onChange={e=>setPayment({...payment,amount:e.target.value})}/></label><label className="wizard-field">Method<select value={payment.method} onChange={e=>setPayment({...payment,method:e.target.value})}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="cheque">Cheque</option><option value="other">Other</option></select></label><label className="wizard-field">Reference number<input value={payment.reference} onChange={e=>setPayment({...payment,reference:e.target.value})}/></label><div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setPayInvoice(null)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?'Saving…':'Record payment'}</button></div></form>}
 <div className="table-toolbar"><label className="table-search"><input placeholder="Search invoice, student or admission number" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 <div className="table-scroll"><table><thead><tr><th>INVOICE</th><th>STUDENT</th><th>DESCRIPTION</th><th>AMOUNT</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th/></tr></thead><tbody>{filtered.map(i=>{const s=students.find(x=>x.id===i.student_id),paid=paidByInvoice[i.id]||0,balance=Math.max(0,Number(i.amount)-paid);return <tr key={i.id}><td>{i.invoice_number}<br/>{new Date(i.due_date+'T00:00:00').toLocaleDateString('en-IN')}</td><td>{s?.first_name??'Student'} {s?.last_name??''}<br/>{s?.admission_number??''}</td><td>{i.title}</td><td>₹{Number(i.amount).toLocaleString('en-IN')}</td><td>₹{paid.toLocaleString('en-IN')}</td><td>₹{balance.toLocaleString('en-IN')}</td><td><span className="plan-pill">{i.status}</span></td><td>{balance>0&&i.status!=='cancelled'&&<button className="text-button" onClick={()=>{setPayInvoice(i);setPayment({amount:balance.toFixed(2),method:'upi',reference:''})}}>Receive</button>}</td></tr>})}</tbody></table>{loading?<div className="empty-state">Loading finance records…</div>:filtered.length===0?<div className="empty-state">No invoices found. Create the first fee invoice.</div>:null}</div>
 </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Finance administration</span></footer></main>
}
