import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGradePlan,reconcileGradePlan,gradePlanValidity,gradePlanPayload,activationCount,validPlanWeight} from '../lib/course-modules/grade-plan.ts';
import {resolveModuleRoute} from '../lib/course-modules/paths.ts';
const file=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const item=(id,weight,counts=true)=>({lesson_block_id:id,counts_toward_grade:counts,grade_weight:weight});
const fixture={course_id:3,method:'AVERAGE',active_items:[item(1,'1.0000'),item(2,'1.0000',false)],draft:null};

test('plan: Decimal de FastAPI, método vigente y borrador separados',()=>{
 const plan=parseGradePlan({...fixture,draft:{method:'WEIGHTED',items:[item(1,'40.0000'),item(2,'60.0000')]}},3);
 assert.equal(plan.method,'AVERAGE');assert.equal(plan.draft.method,'WEIGHTED');
 assert.equal(plan.active_items[0].grade_weight,1);assert.equal(plan.draft.items[0].grade_weight,40);
});
test('plan: rechazar respuesta ajena, IDs repetidos, metadatos o pesos incorrectos',()=>{
 for(const bad of [null,{...fixture,course_id:4},{...fixture,method:'OTHER'},
   {...fixture,active_items:[item(1,1),item(1,2)]},{...fixture,active_items:[item(1,'NaN')]},
   {...fixture,active_items:[item(1,0)]},{...fixture,active_items:[item(1,1,'true')]},
   {...fixture,draft:{method:'AVERAGE',items:[item(1,1),item(1,2)]}},{...fixture,draft:undefined}])
  assert.throws(()=>parseGradePlan(bad,3));
});
test('borrador desactualizado: conserva intersección, retira archivados e incorpora nuevos sin nota',()=>{
 const plan=parseGradePlan({...fixture,active_items:[item(1,1),item(3,1),item(4,1,false)],draft:{method:'WEIGHTED',items:[item(1,'65.5000'),item(2,'34.5000')]}},3);
 const original=structuredClone(plan),merged=reconcileGradePlan(plan);
 assert.deepEqual(merged,{draft:{method:'WEIGHTED',items:[item(1,65.5),item(3,1,false),item(4,1,false)]},added:2,removed:1});
 assert.deepEqual(plan,original);assert.equal(gradePlanValidity('WEIGHTED',merged.draft.items).canActivate,false);
});
test('sin borrador conserva exactamente las actividades vigentes y sus pesos',()=>{
 const plan=parseGradePlan(fixture,3),merged=reconcileGradePlan(plan);
 assert.deepEqual(merged.draft.items,plan.active_items);assert.notEqual(merged.draft.items[0],plan.active_items[0]);
 assert.equal(merged.added,0);assert.equal(merged.removed,0);
});
test('AVERAGE permite cero actividades incluidas y no requiere suma 100%',()=>{
 for(const items of [[],[item(1,1,false)],[item(1,30),item(2,30)]])assert.equal(gradePlanValidity('AVERAGE',items).canActivate,true);
});
test('WEIGHTED suma exacta con hasta cuatro decimales y excluye actividades no evaluables',()=>{
 assert.equal(gradePlanValidity('WEIGHTED',[item(1,33.3333),item(2,33.3333),item(3,33.3334),item(4,99,false)]).canActivate,true);
 for(const items of [[item(1,99.9999)],[item(1,50),item(2,50.0001)],[item(1,100,false)],[],[item(1,100),item(2,0)]])
  assert.equal(gradePlanValidity('WEIGHTED',items).canActivate,false);
 assert.equal(gradePlanValidity('WEIGHTED',[item(1,35)]).validWeights,true,'Borrador incompleto permitido');
});
test('peso individual: precisión de la BD, positivo y <=100',()=>{
 for(const weight of [0,-1,101,NaN,Infinity,0.00001,23.45678])assert.equal(validPlanWeight(weight),false);
 for(const weight of [0.0001,1,33.3333,100])assert.equal(validPlanWeight(weight),true);
});
test('payload conserva pesos válidos y no permite peso inválido incluido en WEIGHTED',()=>{
 const items=[item(1,30),item(2,70),item(3,45,false),item(4,0,false)];
 assert.deepEqual(gradePlanPayload('WEIGHTED',items).items,[item(1,30),item(2,70),item(3,45,false),item(4,1,false)]);
 assert.throws(()=>gradePlanPayload('WEIGHTED',[item(1,0)]));
 assert.deepEqual(gradePlanPayload('AVERAGE',[item(1,150),item(2,55)]).items,[item(1,1),item(2,55)]);
});
test('confirmación de activación exige curso, método, estado y recálculo válidos',()=>{
 const result={course_id:3,method:'WEIGHTED',activated:true,enrollments_recalculated:0};
 assert.equal(activationCount(result,3,'WEIGHTED'),0);
 for(const bad of [{...result,course_id:9},{...result,method:'AVERAGE'},{...result,activated:false},{...result,enrollments_recalculated:-1},{...result,enrollments_recalculated:'0'}])
  assert.throws(()=>activationCount(bad,3,'WEIGHTED'));
});
test('regresión 415: activación POST envía {} tras guardar el borrador, sin relajar validaciones BFF',()=>{
 const component=file('components/campus/course-module-plan.tsx'),client=file('lib/course-modules/client.ts');
 const draft=component.indexOf("sendJson(modulesUrl(courseId,'grade-plan','draft'),'PUT',payload)");
 const activation=component.indexOf("sendJson(modulesUrl(courseId,'grade-plan','activate'),'POST',{})");
 assert.ok(draft>=0&&activation>draft);
 assert.match(client,/headers:\{'Content-Type':'application\/json'\},body:JSON.stringify\(data\)/);
 assert.deepEqual(resolveModuleRoute(['grade-plan','activate'],'POST',3),{path:'/api/v1/academic-modules/3/grade-plan/activate',form:false});
 const route=file('app/api/course-modules/[id]/[...resource]/route.ts');
 assert.match(route,/mutation\(request,match.form\?'form':'json'\)/);assert.match(route,/json\(request,650000\)/);
 assert.equal(resolveModuleRoute(['grade-plan','activate'],'GET',3),null);
});
test('ningún control ni multipart secundario modifica reglas; se conserva la etiqueta informativa',()=>{
 const settings=file('components/campus/admin-course-detail.tsx'),modules=file('components/campus/course-modules.tsx');
 assert.doesNotMatch(settings,/grade-method|gradeMethod|Método de calificación/);
 assert.doesNotMatch(modules,/setCounts|\.set\('counts_toward_grade'|\.set\('grade_weight'/);
 assert.match(modules,/b\.counts_toward_grade\?' · Cuenta para nota'/);
 assert.match(modules,/La inclusión en la nota y los pesos se gestionan desde Plan de calificación/);
});
test('plan usa actividades activas del servidor, oculta pesos en AVERAGE y bloquea guardado ante error',()=>{
 const component=file('components/campus/course-module-plan.tsx');
 assert.match(component,/b\.is_active&&GRADED_KINDS\.has/);
 assert.match(component,/plan\.active_items\.some/);
 assert.match(component,/reconcileGradePlan\(plan\)/);
 assert.match(component,/method==='WEIGHTED'&&<th>Peso/);
 assert.match(component,/setReady\(false\)/);
 assert.match(component,/busy\|\|loading\|\|!ready/);
 assert.doesNotMatch(file('components/campus/course-modules.tsx'),/count=\{evaluated\.length\}/);
});

test('solicitud real del cliente sendJson incluye Content-Type y cuerpo {} para ambos métodos',async()=>{
 // Resolver únicamente el alias de Next.js dentro de este proceso de prueba.
 const {register}=await import('node:module');
 const target=new URL('../lib/academic/client.ts',import.meta.url).href;
 const hook=`export function resolve(s,c,next){return next(s==='@/lib/academic/client'?${JSON.stringify(target)}:s,c);}`;
 register(`data:text/javascript,${encodeURIComponent(hook)}`,import.meta.url);
 const {sendJson,modulesUrl}=await import('../lib/course-modules/client.ts');
 const previous=globalThis.fetch;
 const received=[];
 globalThis.fetch=async(url,init)=>{
  received.push({url,method:init.method,contentType:new Headers(init.headers).get('Content-Type'),body:init.body});
  if(new Headers(init.headers).get('Content-Type')!=='application/json'||!init.body)
   return new Response(JSON.stringify({message:'Se requiere JSON'}),{status:415});
  return new Response(JSON.stringify({ok:true}),{status:200});
 };
 try{
  for(const method of ['AVERAGE','WEIGHTED']){
   await sendJson(modulesUrl(3,'grade-plan','draft'),'PUT',{method,items:[item(1,100)]});
   await sendJson(modulesUrl(3,'grade-plan','activate'),'POST',{});
  }
  assert.equal(received.length,4);
  for(const i of [1,3])assert.deepEqual(received[i],{url:'/api/course-modules/3/grade-plan/activate',method:'POST',contentType:'application/json',body:'{}'});
 }finally{globalThis.fetch=previous;}
});
