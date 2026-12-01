import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {resolveModuleRoute} from '../lib/course-modules/paths.ts';
import {readFilters,filterQuery,reviewHref,reviewApi,reviewQuery,academicPreviewHeaders,attachmentHref} from '../lib/activity-review/transport.ts';
// Node strip-types no resuelve extensiones implícitas ni alias Next.js; registrar solo los imports de estos tests.
const transport=new URL('../lib/activity-review/transport.ts',import.meta.url).href;
const client=new URL('../lib/academic/client.ts',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,n){return n(s==='./transport'&&c.parentURL?.endsWith('/activity-review/domain.ts')?${JSON.stringify(transport)}:s==='@/lib/academic/client'?${JSON.stringify(client)}:s,c);}`)}`,import.meta.url);
const {readActivity,readParticipants,readDetail,readAttempt,readOpenAttempt,readConversation,readEvents,gradeFields,homeworkGradePayload,parseScore,answerText,selected,optionsFor,surveyPayload,evidencePayload,flattenThread,validateHomeworkFiles,noteText}=await import('../lib/activity-review/domain.ts');
// Fixture capturado del último parche backend mediante FastAPI TestClient y SQLite, no datos de producción.
const fixture=JSON.parse(readFileSync(new URL('./fixtures/activity-review-api.json',import.meta.url),'utf8'));
const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const route=(path,verb='GET')=>resolveModuleRoute(path.split('/'),verb,100);
test('BFF revisión: todas las rutas GET tienen el prefijo exacto del backend',()=>{
 for(const suffix of ['', '/participants','/participants/1004','/participants/1004/attempts/1','/threads','/events']){
  assert.deepEqual(route('review/701'+suffix),{path:'/api/v1/activity-review/courses/100/blocks/701'+suffix,form:false});
  assert.equal(route('review/701'+suffix,'POST'),null);
 }
 assert.equal(route('review/0/participants'),null);
 assert.equal(route('review/701/participants/1004/attempts'),null);
 assert.equal(route('review/701/events/123'),null);
 assert.equal(route('review/701/../../users'),null);
});
test('BFF conserva escrituras asistidas, grade-plan y calificación histórica; no amplía verbos',()=>{
 assert.equal(route('quiz/questions/801/manual-grade/1','PATCH').path,'/api/v1/quiz/questions/801/manual-grade/1');
 assert.equal(route('quiz/questions/801/manual-grade/1','GET'),null);
 assert.equal(route('homework/submissions/1/grade','PUT').path,'/api/v1/homework-response/submissions/1/grade');
 assert.equal(route('assisted/homework/blocks/702/enrollments/1010','POST').form,true);
 assert.equal(route('assisted/quiz/blocks/701/enrollments/1004/start','POST').path,'/api/v1/academic-assisted/quiz/blocks/701/enrollments/1004/start');
 assert.equal(route('grade-plan/activate','POST').path,'/api/v1/academic-modules/100/grade-plan/activate');
});
test('paginación, búsqueda y filtros acotados; no se reenvían tokens ni dominios',()=>{
 const raw=new URLSearchParams({history:'true',page:'2',search:'  Ana ',role:'TEACHER',status:'CALIFICADO',domain:'evil',page_size:'999',token:'secret'});
 const params=new URLSearchParams(reviewQuery(['review','701','participants'],raw));
 assert.deepEqual(Object.fromEntries(params),{history:'true',page:'2',search:'Ana',role:'TEACHER',status:'CALIFICADO',page_size:'20'});
 assert.equal(readFilters(new URLSearchParams('page=-1&role=ADMIN')).page,1);
 assert.equal(readFilters(new URLSearchParams('page=1.1&role=ADMIN')).role,'');
 assert.equal(reviewQuery(['review','701','participants','1004'],raw),'');
});
test('eventos por matrícula/recurso; hilos completos con paginación independiente',()=>{
 const query=new URLSearchParams('page=3&enrollment_id=1004&resource_id=7&history=true&search=secret');
 assert.deepEqual(Object.fromEntries(new URLSearchParams(reviewQuery(['review','705','events'],query))),{page:'3',page_size:'20',enrollment_id:'1004',resource_id:'7'});
 assert.equal(reviewQuery(['review','705','threads'],query),'page=3&page_size=10');
 assert.equal(reviewQuery(['review','705','events'],new URLSearchParams('resource_id=-2&enrollment_id=2.5')),'page=1&page_size=20');
});
test('rutas internas conservan filtros y no mezclan matrícula con IDs de usuario',()=>{
 const filters=readFilters(new URLSearchParams('history=true&search=Ana&page=2'));
 assert.equal(reviewHref(100,702,1010,filters),'/campus/courses/100/modules/review/702/participants/1010?history=true&page=2&search=Ana');
 assert.equal(reviewApi(100,701,'participants',1004,'attempts',1),'/api/course-modules/100/review/701/participants/1004/attempts/1');
});
test('contrato HTTP real: metadatos y listas de tarea, Quiz y encuesta',()=>{
 assert.equal(readActivity(fixture.homework_meta,100,702).kind,'homework');
 for(const [key,block,total] of [['homework_list',702,2],['quiz_list',701,2],['survey_list',704,3]]){
  const result=readParticipants(fixture[key],100,block);assert.equal(result.total,total);assert.equal(result.items.length,total);assert.equal(Object.values(result.status_counts).reduce((n,x)=>n+x,0),total);
 }
 assert.throws(()=>readActivity(fixture.homework_meta,101,702));
 assert.throws(()=>readParticipants(fixture.homework_list,100,701));
});
test('contrato HTTP real: tarea única, detalle pendiente y preservación de identificadores',()=>{
 const result=readDetail(fixture.homework_detail,100,702,1010);
 assert.equal(result.submissions.length,1);assert.equal(result.submissions[0].score,'9.00');assert.equal(result.can_grade,true);
 const pending=readDetail(fixture.homework_pending,100,702,1004);assert.equal(pending.submissions.length,0);assert.equal(pending.participant.can_assist,true);
 assert.throws(()=>readDetail(fixture.homework_detail,100,702,1004));
 const wrong=structuredClone(fixture.homework_detail);wrong.submissions[0].enrollment_id=1004;assert.throws(()=>readDetail(wrong,100,702,1010));
});
test('calificaciones independientes, precarga de feedback y valor cero',()=>{
 const a=gradeFields({score:'7.00',teacher_feedback:'Revisar'}),b=gradeFields({score:'9.00',teacher_feedback:'Excelente'});
 a.score='8.25';a.feedback='Corregido';
 assert.deepEqual(homeworkGradePayload(a.score,a.feedback),{score:8.25,feedback:'Corregido'});
 assert.deepEqual(b,{score:'9.00',feedback:'Excelente'});
 assert.deepEqual(homeworkGradePayload('0',' '),{score:0,feedback:null});
 assert.deepEqual(gradeFields({score:null,teacher_feedback:null}),{score:'',feedback:''});
 for(const invalid of ['', 'NaN','-1','10.01','6.999','Infinity'])assert.throws(()=>parseScore(invalid));
 assert.equal(parseScore('',true),null);assert.equal(noteText(null),'—');assert.equal(noteText('0.00'),'0.00 / 10');
});
test('solicitud real sendJson: guardar una nota solo apunta al ID de su entrega',async()=>{
 const {sendJson,modulesUrl}=await import('../lib/course-modules/client.ts');const previous=globalThis.fetch;const calls=[];
 globalThis.fetch=async(url,init)=>{calls.push({url,method:init.method,body:JSON.parse(init.body),type:new Headers(init.headers).get('Content-Type')});return new Response('{}',{status:200});};
 try{await sendJson(modulesUrl(100,'homework','submissions',12,'grade'),'PUT',homeworkGradePayload('7','A'));await sendJson(modulesUrl(100,'homework','submissions',19,'grade'),'PUT',homeworkGradePayload('9','B'));}
 finally{globalThis.fetch=previous;}
 assert.deepEqual(calls,[{url:'/api/course-modules/100/homework/submissions/12/grade',method:'PUT',body:{score:7,feedback:'A'},type:'application/json'},{url:'/api/course-modules/100/homework/submissions/19/grade',method:'PUT',body:{score:9,feedback:'B'},type:'application/json'}]);
});
test('contrato HTTP real: intentos y snapshots; se rechaza una respuesta ajena',()=>{
 const d=readDetail(fixture.quiz_detail,100,701,1004),a=d.attempts[0];assert.equal(a.score,'10.00');
 const r=readAttempt(fixture.quiz_attempt,701,1004,a.id);assert.equal(r.questions[0].answer,'Quito');assert.equal(r.questions[0].snapshot_available,true);
 assert.throws(()=>readAttempt(fixture.quiz_attempt,701,1010,a.id));assert.throws(()=>readAttempt(fixture.quiz_attempt,702,1004,a.id));assert.throws(()=>readAttempt(fixture.quiz_attempt,701,1004,999));
 const open=readOpenAttempt(fixture.quiz_open,a.id);assert.equal(open.status,'EN_PROGRESO');assert.throws(()=>readOpenAttempt({...fixture.quiz_open,assisted:false},a.id));
});
test('respuestas legibles: booleanos, arrays, números y respuesta ausente',()=>{
 assert.equal(answerText(false),'Falso');assert.equal(answerText(true),'Verdadero');assert.equal(answerText(['Solar','Eólica']),'Solar · Eólica');assert.equal(answerText(0),'0');assert.equal(answerText(null),'Sin respuesta');
 assert.deepEqual(optionsFor({question_type:'TRUE_FALSE'}),[true,false]);assert.equal(selected(['A','C'],'C'),true);assert.equal(selected(false,false),true);assert.equal(selected(5,'5'),false);
});
test('contrato HTTP real: encuestas según audiencia; payload respeta los tipos y requeridos',()=>{
 const d=readDetail(fixture.survey_detail,100,704,1004);assert.equal(d.activity.audience,'BOTH');assert.equal(d.submissions[0].questions[0].answer,5);
 const questions=[{id:1,required:true,question:'Escala'},{id:2,required:true,question:'Opciones'},{id:3,required:false,question:'Comentario'},{id:4,required:true,question:'Bool'}];
 assert.deepEqual(surveyPayload(questions,{1:0,2:['A','B'],4:false}),{1:0,2:['A','B'],4:false});assert.throws(()=>surveyPayload(questions,{1:5,2:[],4:false}));
 assert.throws(()=>evidencePayload('Motivo suficiente','ADMINISTRATIVE',true));assert.equal(evidencePayload('Motivo suficiente','VERBAL',true).evidence_source,'VERBAL');
});
test('contrato HTTP real: foro por hilos y auditoría del recurso',()=>{
 const forum=readConversation(fixture.forum,100,705);assert.equal(forum.threads.length,1);const ordered=flattenThread(forum.threads[0]);assert.deepEqual(ordered.map(x=>x.depth),[0,1]);assert.equal(ordered[1].post.parent_id,ordered[0].post.id);
 const e=readEvents(fixture.events);assert.equal(e.total,2);assert.ok(e.items.every(x=>x.action==='FORUM_POST'&&x.enrollment_id===1004));
});
test('render de conversaciones: ciclos y huérfanos se visitan una sola vez',()=>{
 const posts=[{id:1,parent_id:2},{id:2,parent_id:1},{id:3,parent_id:99},{id:4,parent_id:2}];
 const nodes=flattenThread({root_id:1,posts});assert.deepEqual(new Set(nodes.map(x=>x.post.id)),new Set([1,2,3,4]));assert.equal(nodes.length,4);
});
test('visor académico privado: 200/206/416, Range, MIME seguro y sin cabeceras de sesión',()=>{
 assert.equal(route('homework/attachments/1/academic-preview').path,'/api/v1/homework-response/attachments/1/academic-preview');
 assert.equal(attachmentHref(100,1,true),'/api/course-modules/100/homework/attachments/1/academic-preview');
 const h=academicPreviewHeaders(new Response('%PDF-',{status:206,headers:{'Content-Type':'application/pdf','Content-Range':'bytes 0-4/14','Content-Length':'5','Accept-Ranges':'bytes','Content-Disposition':'inline; filename=tarea.pdf','Set-Cookie':'secret=abc','Location':'https://private-s3.invalid'}}));
 assert.equal(h.get('Content-Range'),'bytes 0-4/14');assert.equal(h.get('Accept-Ranges'),'bytes');assert.equal(h.get('Cache-Control'),'private, no-store');assert.equal(h.get('Set-Cookie'),null);assert.equal(h.get('Location'),null);assert.equal(h.get('X-Frame-Options'),'SAMEORIGIN');
 assert.equal(academicPreviewHeaders(new Response('<svg/>',{headers:{'Content-Type':'image/svg+xml'}})),null);
 assert.equal(academicPreviewHeaders(new Response('err',{status:416,headers:{'Content-Range':'bytes */14','Content-Type':'application/json'}})).get('Content-Range'),'bytes */14');
 const bff=read('app/api/course-modules/[id]/[...resource]/route.ts');assert.match(bff,/Range:request\.headers\.get\('range'\)/);assert.match(bff,/\[200,206,416\]\.includes/);
});
test('archivos: límite de transporte actual, máximo cinco y 25 MiB acumulados',()=>{
 const mib=1024*1024;assert.doesNotThrow(()=>validateHomeworkFiles([{size:10*mib},{size:15*mib}]));assert.throws(()=>validateHomeworkFiles([{size:20*mib},{size:6*mib}]));assert.throws(()=>validateHomeworkFiles(Array.from({length:6},()=>({size:1}))));
});
test('nueva página campus, autorización de rol y navegación sin modal antiguo',()=>{
 const page=read('app/campus/courses/[id]/[section]/review/[blockId]/[[...participant]]/page.tsx');assert.match(page,/getCourseWorkspace\(course\)/);assert.match(page,/ws\.workspace\.role==='STUDENT'/);assert.match(page,/mayOpenSection/);
 const modules=read('components/campus/course-modules.tsx');assert.match(modules,/router\.push\(reviewHref\(courseId,b\.id\)\)/);assert.doesNotMatch(modules,/setReview\(|<CourseModuleReview/);
 const home=read('components/campus/activity-review/homework.tsx');assert.match(home,/key=\{`\$\{p\.enrollment_id\}:\$\{row\.id\}`\}/);assert.match(home,/d\.can_grade===true&&!p\.read_only&&rows\.length===1/);
 const shared=read('components/campus/activity-review/shared.tsx');assert.match(shared,/controller\.abort\(\)/);assert.match(shared,/if\(active\)/);assert.match(shared,/beforeunload/);
 const quiz=read('components/campus/activity-review/quiz.tsx');assert.doesNotMatch(quiz,/JSON\.stringify/);assert.match(quiz,/p\.can_resume_assisted&&!p\.read_only/);assert.match(quiz,/view\.can_grade_legacy&&!p\.read_only/);
 const survey=read('components/campus/activity-review/survey.tsx');assert.doesNotMatch(survey,/<table/);assert.match(survey,/AnswerView q=\{q\}/);
});
test('historial: el contrato exige que read_only sea la negación de is_current',()=>{
 const historic=structuredClone(fixture.homework_detail);historic.participant.is_current=false;historic.participant.read_only=true;historic.participant.enrollment_status='CANCELADO';historic.participant.can_assist=false;historic.can_grade=false;
 assert.equal(readDetail(historic,100,702,1010).can_grade,false);
 historic.participant.read_only=false;assert.throws(()=>readDetail(historic,100,702,1010));
});
