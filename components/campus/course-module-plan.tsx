'use client';
import { confirmAction, ToastMessage } from '@/components/ui/notifications';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { apiErrorMessage, requestJson } from '@/lib/academic/client';
import { modulesUrl, sendJson } from '@/lib/course-modules/client';
import { parseStructure, GRADED_KINDS, type GradePlanDraft, type GradePlanItem } from '@/lib/course-modules/domain';
import { activationCount, gradePlanPayload, gradePlanValidity, parseGradePlan, reconcileGradePlan, validPlanWeight } from '@/lib/course-modules/grade-plan';
import css from './course-modules.module.css';

const methodLabel=(method:GradePlanDraft['method'])=>method==='AVERAGE'?'Promedio simple':'Ponderado por pesos (%)';
const formatPercent=(units:number)=> (units/10000).toLocaleString('es-EC',{minimumFractionDigits:2,maximumFractionDigits:4});
export function CourseModulePlan({courseId,onClose,onSaved}:{courseId:number;onClose:()=>void;onSaved:()=>void}){
 const [activeMethod,setActiveMethod]=useState<GradePlanDraft['method']>('AVERAGE');
 const [method,setMethod]=useState<GradePlanDraft['method']>('AVERAGE'),[items,setItems]=useState<GradePlanItem[]>([]),[titles,setTitles]=useState<Record<number,string>>({});
 const [loading,setLoading]=useState(true),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[dirty,setDirty]=useState(false);
 const [hasDraft,setHasDraft]=useState(false),[reconciled,setReconciled]=useState('');
 const load=useCallback(async()=>{setLoading(true);setReady(false);setError('');try{
  const [data,structure]=await Promise.all([requestJson(modulesUrl(courseId,'grade-plan')),requestJson(modulesUrl(courseId,'structure'))]);
  const plan=parseGradePlan(data,courseId),tree=parseStructure(structure,courseId);
  const names:Record<number,string>={};
  for(const m of tree.modules)for(const l of m.lessons)for(const b of l.blocks)
   if(b.is_active&&GRADED_KINDS.has(b.block_type))names[b.id]=b.title;
  // Las dos lecturas pueden cruzarse con una edición simultánea. No usar un
  // conteo del árbol de la página padre (puede estar desactualizado).
  if(Object.keys(names).length!==plan.active_items.length||plan.active_items.some(i=>!(i.lesson_block_id in names)))
   throw Error('La estructura cambió durante la consulta. Actualiza el plan antes de guardar.');
  const merged=reconcileGradePlan(plan),changed=merged.added>0||merged.removed>0;
  setActiveMethod(plan.method);setMethod(merged.draft.method);setItems(merged.draft.items);setTitles(names);
  setHasDraft(plan.draft!==null);setDirty(changed);
  setReconciled(changed?`Se ajustó el borrador a las actividades actuales: ${merged.added} incorporada(s) sin incluir en la nota y ${merged.removed} retirada(s). Revisa y guarda el plan. Las notas vigentes no han cambiado.`:'');
  setReady(true);
 }catch(e){setError(apiErrorMessage(e));}finally{setLoading(false);}},[courseId]);
 useEffect(()=>{void load();},[load]);
 const {validWeights,total,canActivate}=gradePlanValidity(method,items);
 const normalizesHiddenWeight=items.some(i=>(method==='AVERAGE'||!i.counts_toward_grade)&&!validPlanWeight(i.grade_weight));
 const setItem=(id:number,update:Partial<GradePlanItem>)=>{setDirty(true);setNotice('');setItems(s=>s.map(i=>i.lesson_block_id===id?{...i,...update}:i));};
 async function reload(){if(busy||loading)return;if(dirty&&!(await confirmAction('¿Descartar los cambios locales y volver a consultar el plan guardado?')))return;setNotice('');await load();}
 async function close(){if(busy)return;if(dirty&&!(await confirmAction('¿Cerrar sin guardar los cambios locales del plan?')))return;onClose();}
 async function save(activate=false){if(busy||loading||!ready||!validWeights||activate&&!canActivate)return;
  setBusy(true);setError('');setNotice('');let draftSaved=false;
  try{
   const payload=gradePlanPayload(method,items);
   const saved=parseGradePlan(await sendJson(modulesUrl(courseId,'grade-plan','draft'),'PUT',payload),courseId);
   if(!saved.draft||saved.draft.method!==method||saved.draft.items.length!==payload.items.length||payload.items.some(i=>!saved.draft!.items.some(j=>i.lesson_block_id===j.lesson_block_id&&i.counts_toward_grade===j.counts_toward_grade&&i.grade_weight===j.grade_weight)))
    throw Error('FastAPI no confirmó el borrador enviado');
   draftSaved=true;setItems(payload.items);setActiveMethod(saved.method);setHasDraft(true);setDirty(false);setReconciled('');
   if(activate){
    // El BFF exige Content-Type application/json y un objeto JSON en POST.
    // Los pesos ya están en el borrador persistido; {} es intencional.
    const result=await sendJson(modulesUrl(courseId,'grade-plan','activate'),'POST',{});
    const n=activationCount(result,courseId,method);
    setActiveMethod(method);setHasDraft(false);setNotice(`Plan activado. FastAPI recalculó ${n} matrículas.`);onSaved();await load();
   }else setNotice('Borrador guardado. No se modificó la nota vigente.');
  }catch(e){setError(`${draftSaved?'Borrador guardado, pero no se confirmó la activación. ':''}${apiErrorMessage(e)}. Actualiza el plan para comprobar el estado antes de reintentar.`);
   // Si la respuesta se perdió o la estructura cambió, no permitir reenvíos
   // ciegos: conservar edición local hasta que el usuario decida recargar.
   setReady(false);
  }finally{setBusy(false);}}
 return <div className={css.backdrop}><section role="dialog" aria-modal="true" aria-label="Plan de calificación" className={`${css.modal} ${css.wide}`}>
  <div className={css.modalTop}><h2>Plan de calificación</h2><button type="button" aria-label="Cerrar" disabled={busy} onClick={()=>void close()}><X size={21}/></button></div>
  <p className={css.info}>Configura aquí el método, las actividades que cuentan y sus pesos. Guardar un borrador no modifica las notas vigentes. Las notas pendientes cuentan como cero.</p>
  {error&&<ToastMessage kind="error" message={error} />}{notice&&<ToastMessage kind="success" message={notice} />}
  {loading?<p className={css.placeholder}><LoaderCircle className={css.spin}/> Cargando plan…</p>:<>
   <div className={css.gradeSummary}><span>Método actualmente vigente</span><strong>{ready?methodLabel(activeMethod):'Sin confirmar'}</strong>
    <button type="button" className={css.smallButton} disabled={busy} onClick={()=>void reload()}><RefreshCw size={15}/> Actualizar plan</button></div>
   {!ready?<p className={css.info} role="alert">{error||'No fue posible confirmar el plan.'} Usa Actualizar plan antes de guardar.</p>:<div className={css.stack}>
   <p className={css.info} role="status">{dirty?'Cambios locales sin guardar.':hasDraft?'Editando un borrador guardado.':'Editando el plan vigente; los cambios necesitan activación.'}</p>
   {reconciled&&<p className={css.info} role="status">{reconciled}</p>}
   <label className={css.field}>Método del plan<select disabled={busy} value={method} onChange={e=>{setMethod(e.target.value as GradePlanDraft['method']);setDirty(true);setNotice('');}}>
     <option value="AVERAGE">Promedio simple (actividades habilitadas por igual)</option><option value="WEIGHTED">Ponderado por pesos (%)</option></select></label>
   <div className={css.tableScroll}><table className={css.table}><thead><tr><th>Actividad</th><th>Cuenta para nota</th>{method==='WEIGHTED'&&<th>Peso (%)</th>}</tr></thead><tbody>
    {items.map(item=><tr key={item.lesson_block_id}><td>{titles[item.lesson_block_id]||`Actividad #${item.lesson_block_id}`}</td>
     <td><input type="checkbox" aria-label={`Cuenta para nota: ${titles[item.lesson_block_id]||item.lesson_block_id}`} checked={item.counts_toward_grade} disabled={busy}
       onChange={e=>setItem(item.lesson_block_id,{counts_toward_grade:e.target.checked})}/></td>
     {method==='WEIGHTED'&&<td>{item.counts_toward_grade?<input className={css.planWeight} type="number" min="0.0001" max="100" step="0.0001" value={item.grade_weight||''} disabled={busy}
       aria-label={`Peso de ${titles[item.lesson_block_id]||item.lesson_block_id}`} aria-invalid={!validPlanWeight(item.grade_weight)}
       onChange={e=>setItem(item.lesson_block_id,{grade_weight:Number(e.target.value)})}/>:<span>No cuenta</span>}</td>}</tr>)}
    {!items.length&&<tr><td colSpan={method==='WEIGHTED'?3:2}>No hay Quiz o tareas activos. Puedes usar promedio sin actividades evaluables.</td></tr>}
   </tbody></table></div>
   <div className={css.gradeSummary}><span>{method==='WEIGHTED'?'Total ponderado de actividades incluidas':'El promedio es automático'}</span>
    <strong>{method==='WEIGHTED'?`${formatPercent(total)} / 100 %`:`${items.filter(i=>i.counts_toward_grade).length} actividades`}</strong>
    {canActivate?<CheckCircle2 size={19} aria-label="Plan completo"/>:<AlertCircle size={19} aria-label="Plan incompleto"/>}</div>
   {method==='WEIGHTED'&&<><div className={css.planProgress} role="progressbar" aria-label="Peso asignado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(total/10000,100)} aria-valuetext={`${formatPercent(total)} %`}>
    <div style={{width:`${Math.min(total/10000,100)}%`}}/></div>
    <p className={css.info}>{!validWeights?'Revisa los pesos: deben ser mayores de 0, como máximo 100 y tener hasta cuatro decimales.':total===1000000?'Distribución completa. Puedes activar el plan.':total<1000000?`Falta distribuir ${formatPercent(1000000-total)} %. Puedes guardar un borrador.`:`Reduce ${formatPercent(total-1000000)} %. Puedes guardar un borrador.`}</p></>}
   {normalizesHiddenWeight&&<p className={css.info}>Los pesos inválidos que no intervienen en el método elegido se guardarán con el valor interno predeterminado (1).</p>}
   <div className={css.formActions}><button type="button" className="lms-outline-button" disabled={busy} onClick={()=>void close()}>Cerrar</button>
    <button type="button" className="lms-outline-button" disabled={busy||!validWeights} onClick={()=>void save(false)}>{busy?'Guardando…':'Guardar borrador'}</button>
    <button type="button" className="button button-primary" disabled={busy||!canActivate} onClick={()=>void save(true)}>{dirty||!hasDraft?'Guardar y activar plan':'Activar plan'}</button></div>
  </div>}</>}
 </section></div>;
}
