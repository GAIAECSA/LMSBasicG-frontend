/** Editor del plan: FastAPI decide actividades vigentes y valida la activación.
 * Los pesos se representan en diezmilésimas (Numeric(8,4) en LessonBlock),
 * evitando aceptar 99.9999% por redondeo a dos decimales.
 */
import type { GradePlan, GradePlanDraft, GradePlanItem } from './domain';

type Method=GradePlanDraft['method'];
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const method=(v:unknown):v is Method=>v==='AVERAGE'||v==='WEIGHTED';
function parseItems(value:unknown):GradePlanItem[]{
 if(!Array.isArray(value))throw Error('Actividades del plan inválidas');
 const ids=new Set<number>();
 return value.map(v=>{
  if(!record(v)||typeof v.lesson_block_id!=='number'||!Number.isSafeInteger(v.lesson_block_id)||v.lesson_block_id<=0||
    ids.has(v.lesson_block_id)||typeof v.counts_toward_grade!=='boolean'||
    !(typeof v.grade_weight==='number'||typeof v.grade_weight==='string'&&/^\d+(\.\d+)?$/.test(v.grade_weight)))throw Error('Actividad del plan inválida');
  const weight=Number(v.grade_weight);
  if(!Number.isFinite(weight)||weight<=0)throw Error('Peso recibido inválido');
  ids.add(v.lesson_block_id);
  return {lesson_block_id:v.lesson_block_id,counts_toward_grade:v.counts_toward_grade,grade_weight:weight};
 });
}
export function parseGradePlan(value:unknown,courseId:number):GradePlan{
 if(!record(value)||value.course_id!==courseId||!method(value.method))throw Error('Plan de calificación inválido');
 const draft=value.draft;
 if(draft!==null&&(!record(draft)||!method(draft.method)))throw Error('Borrador de calificación inválido');
 return {course_id:courseId,method:value.method,active_items:parseItems(value.active_items),
  draft:draft===null?null:{method:draft.method as Method,items:parseItems(draft.items)}};
}
/** IDs actuales del GET grade-plan son la autoridad (solo Quiz/Homework activos).
 * Nunca rescatar IDs archivados del borrador; los nuevos quedan sin incluir.
 * No persiste nada hasta que el usuario guarde expresamente.
 */
export function reconcileGradePlan(plan:GradePlan):{draft:GradePlanDraft;added:number;removed:number}{
 if(!plan.draft)return {draft:{method:plan.method,items:plan.active_items.map(i=>({...i}))},added:0,removed:0};
 const old=new Map(plan.draft.items.map(i=>[i.lesson_block_id,i]));
 const current=new Set(plan.active_items.map(i=>i.lesson_block_id));
 let added=0;
 const items=plan.active_items.map(i=>{
  const previous=old.get(i.lesson_block_id);
  if(previous)return {...previous};
  added++;
  return {...i,counts_toward_grade:false};
 });
 return {draft:{method:plan.draft.method,items},added,removed:plan.draft.items.filter(i=>!current.has(i.lesson_block_id)).length};
}
export function validPlanWeight(weight:number):boolean{
 return Number.isFinite(weight)&&weight>0&&weight<=100&&Number(weight.toFixed(4))===weight;
}
export function planWeightUnits(items:GradePlanItem[]):number{
 return items.reduce((sum,i)=>sum+(i.counts_toward_grade&&validPlanWeight(i.grade_weight)?Math.round(i.grade_weight*10000):0),0);
}
export function gradePlanValidity(method:Method,items:GradePlanItem[]){
 const selected=items.filter(i=>i.counts_toward_grade);
 const validWeights=method==='AVERAGE'||selected.every(i=>validPlanWeight(i.grade_weight));
 const total=planWeightUnits(items);
 return {validWeights,total,canActivate:validWeights&&(method==='AVERAGE'||selected.length>0&&total===1000000)};
}
/** El contrato exige peso positivo <=100 aun para actividades excluidas y AVERAGE.
 * Conservar los pesos válidos; sustituir solo los inválidos sin efecto académico
 * por el valor por defecto 1. Un peso ponderado incluido inválido nunca se guarda.
 */
export function gradePlanPayload(method:Method,items:GradePlanItem[]):GradePlanDraft{
 if(!gradePlanValidity(method,items).validWeights)throw Error('Los pesos de actividades incluidas deben ser mayores de 0, como máximo 100 y tener hasta cuatro decimales.');
 return {method,items:items.map(i=>({...i,grade_weight:validPlanWeight(i.grade_weight)?i.grade_weight:1}))};
}
export function activationCount(value:unknown,courseId:number,expectedMethod:Method):number{
 if(!record(value)||value.course_id!==courseId||value.method!==expectedMethod||value.activated!==true||
  typeof value.enrollments_recalculated!=='number'||!Number.isSafeInteger(value.enrollments_recalculated)||value.enrollments_recalculated<0)
  throw Error('FastAPI no confirmó la activación del plan');
 return value.enrollments_recalculated;
}
