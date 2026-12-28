import {useCallback,useEffect,useMemo,useState} from 'react'
import type {FormEvent} from 'react'
import {Plus,RefreshCw,Search,BookOpen,ArrowLeftRight,RotateCcw,AlertCircle} from 'lucide-react'
import {supabase} from '../lib/supabase'

type Book={id:string;isbn:string|null;title:string;author:string;publisher:string|null;category:string|null;shelf_location:string|null;total_copies:number;available_copies:number}
type Student={id:string;admission_number:string;first_name:string;last_name:string}
type Loan={id:string;book_id:string;student_id:string;issued_at:string;due_on:string;returned_at:string|null;status:'issued'|'returned'|'lost';notes:string|null}
type Tab='catalogue'|'circulation'

export default function LibraryWorkspace({schoolId,fullName}:{schoolId:string;fullName:string}){
 const [books,setBooks]=useState<Book[]>([]),[students,setStudents]=useState<Student[]>([]),[loans,setLoans]=useState<Loan[]>([])
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[query,setQuery]=useState(''),[open,setOpen]=useState(false),[tab,setTab]=useState<Tab>('catalogue')
 const [form,setForm]=useState({isbn:'',title:'',author:'',publisher:'',category:'',shelf:'',copies:'1'})
 const [issue,setIssue]=useState({bookId:'',studentId:'',dueOn:new Date(Date.now()+14*86400000).toISOString().slice(0,10)})
 const [loanQuery,setLoanQuery]=useState('')

 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [bookResult,studentResult,loanResult]=await Promise.all([
   supabase.from('library_books').select('id,isbn,title,author,publisher,category,shelf_location,total_copies,available_copies').eq('school_id',schoolId).order('title').limit(1000),
   supabase.from('students').select('id,admission_number,first_name,last_name').eq('school_id',schoolId).order('first_name').limit(2000),
   supabase.from('library_loans').select('id,book_id,student_id,issued_at,due_on,returned_at,status,notes').eq('school_id',schoolId).order('issued_at',{ascending:false}).limit(2000)
  ])
  if(bookResult.error||studentResult.error){setError((bookResult.error||studentResult.error)!.message)}
  else {
   setBooks((bookResult.data??[]) as Book[])
   setStudents((studentResult.data??[]) as Student[])
   setLoans((loanResult.data??[]) as Loan[])
   if(loanResult.error)setError('Book catalogue is available. Issue and return tracking will activate after the library circulation database migration is deployed.')
  }
  setLoading(false)
 },[schoolId])
 useEffect(()=>{void load()},[load])

 async function submitBook(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('')
  const {data:auth}=await supabase.auth.getUser(),copies=Math.max(0,Number(form.copies))
  const {error:e2}=await supabase.from('library_books').insert({school_id:schoolId,isbn:form.isbn.trim()||null,title:form.title.trim(),author:form.author.trim(),publisher:form.publisher.trim()||null,category:form.category.trim()||null,shelf_location:form.shelf.trim()||null,total_copies:copies,available_copies:copies,created_by:auth.user?.id??null})
  setSaving(false);if(e2){setError(e2.message);return}
  setForm({isbn:'',title:'',author:'',publisher:'',category:'',shelf:'',copies:'1'});setOpen(false);await load()
 }
 async function issueBook(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('')
  const {data:auth}=await supabase.auth.getUser()
  const {error:e2}=await supabase.from('library_loans').insert({school_id:schoolId,book_id:issue.bookId,student_id:issue.studentId,issued_by:auth.user?.id,due_on:issue.dueOn})
  setSaving(false);if(e2){setError(e2.message);return}
  setIssue(v=>({...v,bookId:'',studentId:''}));await load()
 }
 async function returnBook(loan:Loan){
  if(!supabase||loan.status!=='issued')return
  setSaving(true);setError('')
  const {error:e2}=await supabase.from('library_loans').update({status:'returned',returned_at:new Date().toISOString()}).eq('id',loan.id).eq('school_id',schoolId).eq('status','issued')
  setSaving(false);if(e2){setError(e2.message);return}await load()
 }
 const filtered=useMemo(()=>books.filter(b=>`${b.title} ${b.author} ${b.isbn??''} ${b.category??''}`.toLowerCase().includes(query.toLowerCase())),[books,query])
 const bookMap=useMemo(()=>new Map(books.map(b=>[b.id,b])),[books])
 const studentMap=useMemo(()=>new Map(students.map(s=>[s.id,s])),[students])
 const activeLoans=loans.filter(l=>l.status==='issued')
 const overdue=activeLoans.filter(l=>l.due_on<new Date().toISOString().slice(0,10))
 const filteredLoans=loans.filter(l=>{const b=bookMap.get(l.book_id),s=studentMap.get(l.student_id);return `${b?.title??''} ${s?.first_name??''} ${s?.last_name??''} ${s?.admission_number??''}`.toLowerCase().includes(loanQuery.toLowerCase())})
 return <main className="admissions-shell">
  <header className="admissions-header"><div><div className="auth-eyebrow">SOULNOVA • LIBRARY WORKSPACE</div><h1>Library management</h1><p>Welcome, {fullName}. Manage books, issue records and returns.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
  <section className="panel admissions-panel">
   <div className="panel-heading"><div><h2><BookOpen size={17}/> Library overview</h2><p>{books.length} titles · {activeLoans.length} books issued · {overdue.length} overdue</p></div></div>
   <div className="dashboard-stats"><article className="stat-card"><span>Catalogue titles</span><strong>{books.length}</strong></article><article className="stat-card"><span>Copies available</span><strong>{books.reduce((n,b)=>n+b.available_copies,0)}</strong></article><article className="stat-card"><span>Currently issued</span><strong>{activeLoans.length}</strong></article><article className="stat-card"><span>Overdue</span><strong>{overdue.length}</strong></article></div>
   <div className="panel-heading"><div className="workspace-tabs"><button className={tab==='catalogue'?'primary-button':'secondary-button'} onClick={()=>setTab('catalogue')}><BookOpen size={15}/> Catalogue</button><button className={tab==='circulation'?'primary-button':'secondary-button'} onClick={()=>setTab('circulation')}><ArrowLeftRight size={15}/> Issue & return</button></div>
    {tab==='catalogue'&&<button className="primary-button" onClick={()=>setOpen(v=>!v)}><Plus size={15}/> Add book</button>}
   </div>
   {error&&<div className="wizard-error" role="alert">{error}</div>}
   {tab==='catalogue'&&<>
    {open&&<form className="admission-form" onSubmit={submitBook}><label className="wizard-field">Book title<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label className="wizard-field">Author<input required value={form.author} onChange={e=>setForm({...form,author:e.target.value})}/></label><label className="wizard-field">ISBN<input value={form.isbn} onChange={e=>setForm({...form,isbn:e.target.value})}/></label><label className="wizard-field">Publisher<input value={form.publisher} onChange={e=>setForm({...form,publisher:e.target.value})}/></label><label className="wizard-field">Category<input value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></label><label className="wizard-field">Shelf location<input value={form.shelf} onChange={e=>setForm({...form,shelf:e.target.value})}/></label><label className="wizard-field">Total copies<input required type="number" min="0" value={form.copies} onChange={e=>setForm({...form,copies:e.target.value})}/></label><div className="admission-form-actions"><button type="button" className="secondary-button" onClick={()=>setOpen(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?'Saving…':'Add to catalogue'}</button></div></form>}
    <div className="table-toolbar"><label className="table-search"><Search size={16}/><input placeholder="Search title, author, ISBN or category" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    <div className="table-scroll"><table><thead><tr><th>BOOK</th><th>AUTHOR</th><th>ISBN</th><th>CATEGORY</th><th>SHELF</th><th>AVAILABLE / TOTAL</th></tr></thead><tbody>{filtered.map(b=><tr key={b.id}><td>{b.title}</td><td>{b.author}</td><td>{b.isbn??'—'}</td><td>{b.category??'—'}</td><td>{b.shelf_location??'—'}</td><td>{b.available_copies} / {b.total_copies}</td></tr>)}</tbody></table>{!loading&&filtered.length===0&&<div className="empty-state">No books found. Add the first catalogue record.</div>}</div>
   </>}
   {tab==='circulation'&&<>
    <form className="admission-form" onSubmit={issueBook}><h3>Issue a book</h3><label className="wizard-field">Book<select required value={issue.bookId} onChange={e=>setIssue(v=>({...v,bookId:e.target.value}))}><option value="">Select available book</option>{books.filter(b=>b.available_copies>0).map(b=><option key={b.id} value={b.id}>{b.title} · {b.available_copies} available</option>)}</select></label><label className="wizard-field">Student<select required value={issue.studentId} onChange={e=>setIssue(v=>({...v,studentId:e.target.value}))}><option value="">Select student</option>{students.map(s=><option key={s.id} value={s.id}>{s.first_name} {s.last_name} · {s.admission_number}</option>)}</select></label><label className="wizard-field">Due date<input required type="date" min={new Date().toISOString().slice(0,10)} value={issue.dueOn} onChange={e=>setIssue(v=>({...v,dueOn:e.target.value}))}/></label><div className="admission-form-actions"><button className="primary-button" disabled={saving||!books.some(b=>b.available_copies>0)||students.length===0}>{saving?'Processing…':'Issue book'}</button></div></form>
    <div className="table-toolbar"><label className="table-search"><Search size={16}/><input placeholder="Search book, student or admission number" value={loanQuery} onChange={e=>setLoanQuery(e.target.value)}/></label></div>
    <div className="table-scroll"><table><thead><tr><th>BOOK</th><th>STUDENT</th><th>ISSUED</th><th>DUE DATE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{filteredLoans.map(l=>{const b=bookMap.get(l.book_id),s=studentMap.get(l.student_id),isOverdue=l.status==='issued'&&l.due_on<new Date().toISOString().slice(0,10);return <tr key={l.id}><td>{b?.title??'Book unavailable'}</td><td>{s? `${s.first_name} ${s.last_name} · ${s.admission_number}`:'Student unavailable'}</td><td>{new Date(l.issued_at).toLocaleDateString()}</td><td>{l.due_on}</td><td>{isOverdue?<span className="status-badge status-danger"><AlertCircle size={12}/> Overdue</span>:<span className="status-badge">{l.status}</span>}</td><td>{l.status==='issued'?<button className="secondary-button" disabled={saving} onClick={()=>void returnBook(l)}><RotateCcw size={14}/> Mark returned</button>:l.returned_at?new Date(l.returned_at).toLocaleDateString():'—'}</td></tr>})}</tbody></table>{!loading&&filteredLoans.length===0&&<div className="empty-state">No circulation records yet.</div>}</div>
   </>}
   {loading&&<div className="empty-state">Loading library records…</div>}
  </section><footer className="footer"><span>© 2026 SoulNova Technologies</span><span>Library administration</span></footer>
 </main>
}
