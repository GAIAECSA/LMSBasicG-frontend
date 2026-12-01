'use client';
import { useEffect, useRef, useState, createContext, useContext, type ReactNode, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw, ShieldCheck, AlertCircle } from 'lucide-react';
import { requestJson, apiErrorMessage } from '@/lib/academic/client';
import { confirmAction, notify } from '@/components/ui/notifications';
import { answerText, optionsFor, selected, STATUS, EVIDENCE, dateText, noteText, evidencePayload, readEvents, type Question, type Participant, type Page } from '@/lib/activity-review/domain';
import { reviewApi } from '@/lib/activity-review/transport';
import css from './activity-review.module.css';

/** Abort old reads on navigation; even a fetch implementation that ignores abort cannot overwrite the next selection. */
export function useRead<T>(url:string|null,parse:(value:unknown)=>T,revision=0){
 const parser=useRef(parse);parser.current=parse;
 const [state,setState]=useState<{url:string|null;revision:number;data:T|null;error:string;loading:boolean}>({url:null,revision:-1,data:null,error:'',loading:true});
 useEffect(()=>{if(!url)return;const controller=new AbortController();let active=true;
  setState({url,revision,data:null,error:'',loading:true});
  requestJson(url,controller.signal).then(v=>{if(active){const data=parser.current(v);setState({url,revision,data,error:'',loading:false});}}).catch(e=>{if(active&&!controller.signal.aborted)setState({url,revision,data:null,error:apiErrorMessage(e),loading:false});});
  return ()=>{active=false;controller.abort();};
 },[url,revision]);
 return state.url===url&&state.revision===revision?state:{data:null,error:'',loading:!!url};
}
const ReviewContext=createContext<{busy:boolean;dirty:boolean;setDirty:(v:boolean)=>void;run:(fn:()=>Promise<unknown>,message:string,question?:string,after?:()=>void)=>Promise<void>;navigate:(href:string)=>Promise<void>;reload:()=>Promise<void>;revision:number;error:string}|null>(null);
export function ReviewScope({children}:{children:ReactNode}){
 const router=useRouter();const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[error,setError]=useState('');const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(!dirty&&!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,busy]);
 async function allowLeave(){if(!mounted.current||lock.current)return false;const allowed=!dirty||await confirmAction('Hay cambios sin guardar. ¿Deseas descartarlos?');return allowed&&mounted.current&&!lock.current;}
 async function navigate(href:string){if(await allowLeave()){setDirty(false);router.push(href);}}
 async function reload(){if(await allowLeave()){setDirty(false);setError('');setRevision(v=>v+1);}}
 async function run(fn:()=>Promise<unknown>,message:string,question?:string,after?:()=>void){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{if(question&&!(await confirmAction(question)))return;if(!mounted.current)return;await fn();if(!mounted.current)return;setDirty(false);notify(message,'success');after?.();setRevision(v=>v+1);}
  catch(e){if(mounted.current){setError(`${apiErrorMessage(e)}. Si se interrumpió la conexión, actualiza antes de repetir.`);notify(apiErrorMessage(e),'error');}}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <ReviewContext.Provider value={{busy,dirty,setDirty,run,navigate,reload,revision,error}}>{children}</ReviewContext.Provider>;
}
export function useReview(){const c=useContext(ReviewContext);if(!c)throw Error('Falta contexto de revisión');return c;}
export function Back({href,label='Volver al listado'}:{href:string;label?:string}){const {navigate,busy}=useReview();return <button className="lms-outline-button" disabled={busy} onClick={()=>void navigate(href)}><ArrowLeft size={16}/> {label}</button>;}
export function Refresh(){const {reload,busy}=useReview();return <button className="lms-outline-button" disabled={busy} onClick={()=>void reload()}><RefreshCw size={15}/> Actualizar</button>;}
export function ReadState({error,loading}:{error:string;loading:boolean}){return error?<div role="alert" className={css.warning}><AlertCircle size={18}/> {error} <Refresh/></div>:loading?<div className={css.empty} role="status">Consultando actividad…</div>:null;}
export function Pager({data,onPage,disabled=false}:{data:Page;onPage:(page:number)=>void;disabled?:boolean}){return <div className={css.pager}><button className="lms-outline-button" disabled={disabled||data.page<=1} onClick={()=>onPage(data.page-1)}><ChevronLeft size={16}/> Anterior</button><span>{data.total?`${Math.min((data.page-1)*data.page_size+1,data.total)}–${Math.min(data.page*data.page_size,data.total)} de ${data.total}`:'0 resultados'}</span><button className="lms-outline-button" disabled={disabled||data.page*data.page_size>=data.total} onClick={()=>onPage(data.page+1)}>Siguiente <ChevronRight size={16}/></button></div>;}
export function Status({value}:{value:string}){return <span className={`${css.status} ${['CALIFICADO','RESPONDIDA','PARTICIPA'].includes(value)?css.good:['ENTREGADO','PENDIENTE','EN_PROGRESO'].includes(value)?css.wait:['INCONSISTENTE','NO_DISPONIBLE'].includes(value)?css.bad:css.neutral}`}>{STATUS[value]||value}</span>;}
export function Person({p}:{p:Participant}){return <div className={css.person}><span className={css.avatar}>{p.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()||'?'}</span><div><strong>{p.name||p.username}</strong><small>{p.username}{p.email?` · ${p.email}`:''}</small>{p.read_only&&<small>Matrícula #{p.enrollment_id} · {p.enrollment_status}{p.enrollment_deleted?' · Archivada':''}</small>}</div></div>;}
export function EvidenceFields({reason,source,onReason,onSource,survey=false}:{reason:string;source:string;onReason:(v:string)=>void;onSource:(v:string)=>void;survey?:boolean}){return <fieldset className={css.evidence}><legend><ShieldCheck size={17}/> Registro asistido y auditoría</legend><label>Motivo de intervención<textarea required minLength={10} maxLength={3000} rows={3} value={reason} onChange={e=>onReason(e.target.value)} placeholder="Justifica la intervención (mínimo 10 caracteres)."/></label><label>Origen de la evidencia<select value={source} onChange={e=>onSource(e.target.value)}>{Object.entries(EVIDENCE).filter(([k])=>!survey||k!=='ADMINISTRATIVE').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><small>Se conservarán el participante, el operador real, el motivo, el origen y la fecha. No acredita por sí solo participación personal.</small></fieldset>;}
export function useEvidence(survey=false){const [reason,setReason]=useState(''),[source,setSource]=useState(survey?'PAPER':'ADMINISTRATIVE');return {reason,source,onReason:setReason,onSource:setSource,payload:()=>evidencePayload(reason,source,survey)};}
export function EditForm({children,onSubmit}:{children:ReactNode;onSubmit:()=>void}){const {busy,setDirty}=useReview();function submit(e:FormEvent){e.preventDefault();if(!busy)onSubmit();}return <form onSubmit={submit} onChange={()=>setDirty(true)} className={css.stack}><fieldset className={css.formFields} disabled={busy}>{children}</fieldset></form>;}
export function AnswerInput({q,value,onChange}:{q:Question;value:unknown;onChange:(v:unknown)=>void}){
 const options=optionsFor(q),multi=['MULTIPLE','multiple'].includes(q.question_type);
 if(['text','OPEN'].includes(q.question_type))return <textarea rows={3} maxLength={10000} value={typeof value==='string'?value:''} onChange={e=>onChange(e.target.value)} required={q.required}/>;
 return options.length?<div className={q.question_type==='scale'?css.scaleOptions:css.options}>{options.map((option,i)=><label key={i} className={css.option}><input type={multi?'checkbox':'radio'} name={`question-${q.id}`} checked={selected(value,option)} onChange={e=>onChange(multi?(e.target.checked?[...(Array.isArray(value)?value:[]),option]:(Array.isArray(value)?value:[]).filter(x=>x!==option)):option)}/>{answerText(option)}</label>)}</div>:<p className={css.warning}>No hay opciones disponibles para esta pregunta.</p>;
}
export function AnswerView({q}:{q:Question}){const options=optionsFor(q);return options.length?<><div className={q.question_type==='scale'?css.scaleOptions:css.options}>{options.map((o,i)=><div key={i} className={`${css.option} ${selected(q.answer,o)?css.chosen:''}`}><span>{selected(q.answer,o)?'✓':'○'}</span> {answerText(o)}</div>)}</div><p className={css.muted}>Respuesta: {answerText(q.answer)}</p></>:<p className={css.answer}>{answerText(q.answer)}</p>;}
export function AuditPanel({course,block,enrollment,resource}:{course:number;block:number;enrollment?:number;resource?:number}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(1);const {revision}=useReview();const params=new URLSearchParams({page:String(page)});if(enrollment)params.set('enrollment_id',String(enrollment));if(resource)params.set('resource_id',String(resource));const data=useRead(open?reviewApi(course,block,'events')+'?'+params:null,readEvents,revision);
 return <section className={css.panel}><details open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary><ShieldCheck size={17}/> Historial de intervenciones auditadas</summary>{open&&<div className={css.stack}><ReadState {...data}/>{data.data&&<>{!data.data.items.length?<p className={css.muted}>No hay intervenciones registradas para esta selección.</p>:data.data.items.map(e=><article key={e.id} className={css.audit}><strong>{({QUIZ_STARTED:'Inicio asistido',QUIZ_SUBMITTED:'Entrega asistida de Quiz',QUIZ_OVERRIDE:'Corrección de nota',HOMEWORK_SUBMITTED:'Entrega asistida',SURVEY_TRANSCRIBED:'Encuesta transcrita',FORUM_POST:'Publicación asistida'} as Record<string,string>)[e.action]||e.action}</strong><small>{dateText(e.created_at)} · {e.operator_name||`Operador #${e.operator_user_id}`} · Matrícula #{e.enrollment_id}</small><p>{e.reason}</p><small>{EVIDENCE[e.evidence_source]||e.evidence_source}</small>{e.action==='QUIZ_OVERRIDE'&&<small>Antes: {noteText(e.details.before as string)} · Después: {noteText(e.details.after as string)}{e.details.override===false?' · Restauración del cálculo':''}</small>}{e.details.score!=null&&<small>Nota registrada: {noteText(e.details.score as string)}</small>}</article>)}<Pager data={data.data} onPage={setPage}/></>}</div>}</details></section>;
}
