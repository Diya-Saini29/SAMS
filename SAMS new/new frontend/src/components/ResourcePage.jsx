import {useEffect,useMemo,useState} from 'react';
import {Plus,Search,Edit3,Trash2,X,RefreshCw} from 'lucide-react';
import {useAuth} from '../context/AuthContext';

const DATE_TYPES=['date','datetime-local'];

// resource: permission key (e.g. 'flights'). If given, Add/Edit/Delete buttons follow the user's permissions.
export default function ResourcePage({title,subtitle,icon:Icon,api,fields,columns,searchKeys=[],resource}){
  const{can}=useAuth();
  const allow=action=>!resource||can(resource,action);
  const canCreate=allow('create'),canUpdate=allow('update'),canDelete=allow('delete'),showActions=canUpdate||canDelete;
  const[rows,setRows]=useState([]),[query,setQuery]=useState(''),[editing,setEditing]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
  const load=async()=>{setBusy(true);setError('');try{const r=await api.list();setRows(r.data.data||[])}catch(e){setError(e.response?.data?.message||'Could not load records. Check that the backend is running and that this role has access.')}finally{setBusy(false)}};
  useEffect(()=>{load()},[]);
  const filtered=useMemo(()=>rows.filter(r=>!query||searchKeys.some(k=>String(r[k]??'').toLowerCase().includes(query.toLowerCase()))),[rows,query,searchKeys]);
  // Sensitive changes come back as 202 "sent for approval" (SRS F6) — tell the user instead of silently closing
  const notice=r=>{if(r?.status===202||r?.data?.pending||r?.data?.urgent)alert(r.data.message)};
  // Edits send back the version the user opened; if someone saved first the server answers 409 (SRS NFR-5, TC-15)
  const save=async data=>{try{const r=editing?._id?await api.update(editing._id,editing.updatedAt?{...data,updatedAt:editing.updatedAt}:data):await api.create(data);setEditing(null);notice(r);load()}catch(e){if(e.response?.status===409&&e.response?.data?.conflict){alert(e.response.data.message);setEditing(null);load();return}alert(e.response?.data?.message||'Save failed')}};  const remove=async id=>{if(!window.confirm('Delete this record?'))return;try{const r=await api.remove(id);notice(r);load()}catch(e){alert(e.response?.data?.message||'Delete failed')}};
  return <div className="fade-in"><div className="resource-heading"><div><div className="resource-title"><div className="resource-icon"><Icon size={24}/></div><div><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div></div></div><div className="resource-actions"><button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18}/></button>{canCreate&&<button className="primary-button" onClick={()=>setEditing({})}><Plus size={18}/>Add {title.replace(/s$/,'')}</button>}</div></div><div className="toolbar card"><div className="search-wrap"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={`Search ${title.toLowerCase()}...`}/></div></div>{error&&<div className="error-box">{error}</div>}<div className="table-card card"><div className="table-scroll"><table><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}{showActions&&<th>Actions</th>}</tr></thead><tbody>{busy?<tr><td colSpan={columns.length+(showActions?1:0)} className="empty">Loading…</td></tr>:filtered.length===0?<tr><td colSpan={columns.length+(showActions?1:0)} className="empty">No records found.</td></tr>:filtered.map(r=><tr key={r._id}>{columns.map(c=><td key={c.key}>{c.render?c.render(r):String(r[c.key]??'—')}</td>)}{showActions&&<td><div className="row-actions">{canUpdate&&<button onClick={()=>setEditing(r)} title="Edit"><Edit3 size={16}/></button>}{canDelete&&<button onClick={()=>remove(r._id)} title="Delete"><Trash2 size={16}/></button>}</div></td>}</tr>)}</tbody></table></div></div>{editing&&<FormModal title={`${editing._id?'Edit':'Add'} ${title.replace(/s$/,'')}`} fields={fields} initial={editing} onClose={()=>setEditing(null)} onSave={save}/>}</div>
}

// Options can be strings or {value,label}; a field may also provide
// loadOptions: async () => [{value,label}] (e.g. a flight picker)
const normalise=o=>typeof o==='object'?o:{value:o,label:o};

function SelectField({field,value,onChange}){
  const[loaded,setLoaded]=useState(null);
  useEffect(()=>{if(!field.loadOptions)return;let live=true;field.loadOptions().then(o=>{if(live)setLoaded(o)}).catch(()=>{if(live)setLoaded([])});return()=>{live=false}},[field.loadOptions]);
  const options=(field.loadOptions?loaded||[]:field.options||[]).map(normalise);
  return <select required={field.required!==false} value={value??''} onChange={e=>onChange(e.target.value)}><option value="">{field.loadOptions&&!loaded?'Loading…':'Select…'}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
}

// Field options: type 'textarea' for long text, default (value when adding), createOnly (only when adding, e.g. password), showIf(form) (conditional field)
function FormModal({title,fields:allFields,initial,onClose,onSave}){
  const isEdit=Boolean(initial?._id);
  const[form,setForm]=useState(()=>Object.fromEntries(allFields.map(f=>[f.key,formatInitial(initial[f.key]??(isEdit?undefined:f.default),f.type)])));
  const fields=allFields.filter(f=>!(isEdit&&f.createOnly)&&(!f.showIf||f.showIf(form)));
  const[saving,setSaving]=useState(false);
  const submit=async e=>{e.preventDefault();setSaving(true);const payload=Object.fromEntries(fields.map(f=>[f.key,form[f.key]]));fields.forEach(f=>{if(f.type==='number')payload[f.key]=Number(payload[f.key]);if(DATE_TYPES.includes(f.type)&&payload[f.key])payload[f.key]=new Date(payload[f.key]).toISOString()});await onSave(payload);setSaving(false)};
  return <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h3>{title}</h3><button onClick={onClose}><X/></button></div><form onSubmit={submit} className="form-grid">{fields.map(f=><label key={f.key} className={f.type==='textarea'?'span-2':''}><span>{f.label}</span>{f.type==='select'?<SelectField field={f} value={form[f.key]} onChange={v=>setForm({...form,[f.key]:v})}/>:f.type==='textarea'?<textarea rows={4} required={f.required!==false} value={form[f.key]??''} onChange={e=>setForm({...form,[f.key]:e.target.value})}/>:<input required={f.required!==false} type={f.type||'text'} value={form[f.key]??''} onChange={e=>setForm({...form,[f.key]:e.target.value})}/>}</label>)}<div className="modal-actions"><button type="button" onClick={onClose} className="secondary-button">Cancel</button><button disabled={saving} className="primary-button">{saving?'Saving…':'Save'}</button></div></form></div></div>
}

// Turns a stored value into what the input expects.
// Dates are shown in the user's LOCAL time (not UTC) so editing doesn't shift them.
function formatInitial(v,type){
  if(v==null)return '';
  if(typeof v==='object'&&!(v instanceof Date))return String(v._id??''); // populated reference, e.g. flight
  if(DATE_TYPES.includes(type)){
    const d=new Date(v);if(Number.isNaN(d.getTime()))return '';
    const local=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString();
    return type==='date'?local.slice(0,10):local.slice(0,16);
  }
  return String(v);
}