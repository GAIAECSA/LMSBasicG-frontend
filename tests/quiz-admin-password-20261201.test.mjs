import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blankQuestion,draftFromQuestion,questionPayload,correctionAnswer,toggleCorrect,removeOption,parseQuizEditState} from '../lib/course-modules/quiz-editor.ts';
import {validUpdateUser,validAdminPassword,legacyUpdatePayload,validCreateUser} from '../lib/users/types.ts';
import {resolveModuleRoute} from '../lib/course-modules/paths.ts';
import {AcademicApiError,requestJson} from '../lib/academic/client.ts';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const before={has_attempts:false,can_edit_questions:true,can_correct_answer:false};
const after={has_attempts:true,can_edit_questions:false,can_correct_answer:true};
const question={id:2,question:'Capital',question_type:'SINGLE',options:['Quito','Lima','Bogotá'],correct_answer:'Quito',value:2,order:0};
test('estado del Quiz estricto, sin inferir a partir de resultados ni aceptar banderas contradictorias',()=>{
 assert.deepEqual(parseQuizEditState(before),before);assert.deepEqual(parseQuizEditState(after),after);
 for(const malformed of [null,{},[],{...before,can_correct_answer:true},{...before,has_attempts:0},{...after,can_edit_questions:true}])assert.throws(()=>parseQuizEditState(malformed));
});
test('ruta de estado solo GET y sin ID inválido',()=>{
 assert.deepEqual(resolveModuleRoute(['quiz','blocks','2','edit-state'],'GET',5),{path:'/api/v1/quiz/blocks/2/edit-state',form:false});
 for(const verb of ['POST','PATCH','DELETE','PUT'])assert.equal(resolveModuleRoute(['quiz','blocks','2','edit-state'],verb,5),null);
 assert.equal(resolveModuleRoute(['quiz','blocks','../2','edit-state'],'GET',5),null);
});
test('editar respuesta correcta y opciones a la vez, conservar por índice y normalizar espacios',()=>{
 const draft=draftFromQuestion(question);draft.options[0]=' Quito D.M. ';assert.deepEqual(draft.correct,[0]);
 assert.deepEqual(questionPayload(draft,true,0),{question_type:'SINGLE',question:'Capital',options:['Quito D.M.','Lima','Bogotá'],correct_answer:'Quito D.M.',value:2,order:0});
 assert.equal(questionPayload(toggleCorrect(draft,1,true),false,0).correct_answer,'Lima');
});
test('selección por índice no selecciona otras opciones vacías y ajusta índices al eliminar',()=>{
 const draft=toggleCorrect({...blankQuestion(),options:['','','C']},1,true);assert.deepEqual(draft.correct,[1]);
 assert.deepEqual(removeOption(draft,0).correct,[0]);assert.deepEqual(removeOption(draft,1).correct,[]);
 assert.equal(removeOption(blankQuestion(),0).options.length,2);
});
test('selección múltiple valida mínimo dos distintas y permite quitar una selección',()=>{
 let draft={...blankQuestion(),question_type:'MULTIPLE',question:'Selecciona',options:['A','B','C']};
 draft=toggleCorrect(draft,0,true);assert.throws(()=>questionPayload(draft,false,1),/al menos dos respuestas/);
 draft=toggleCorrect(draft,1,true);draft=toggleCorrect(draft,1,true);assert.deepEqual(questionPayload(draft,false,1).correct_answer,['A','B']);
 assert.deepEqual(toggleCorrect(draft,0,false).correct,[1]);
});
test('verdadero/falso envía booleano false, no string ni opción',()=>{
 const draft={...blankQuestion(),question_type:'TRUE_FALSE',question:'Afirmación',trueFalse:false};
 assert.equal(questionPayload(draft,false,0).options,null);assert.equal(questionPayload(draft,false,0).correct_answer,false);assert.equal(correctionAnswer(draft),false);
});
test('rechazar enunciado vacío, opciones duplicadas, vacías, índices inválidos y puntuación inválida',()=>{
 const draft={...blankQuestion(),question:'Pregunta',options:['A','B'],correct:[0]};
 for(const bad of [{...draft,question:' '},{...draft,options:['A',' A ']},{...draft,options:['','B']},{...draft,options:['A']},{...draft,correct:[9]},{...draft,value:0},{...draft,value:NaN}])assert.throws(()=>questionPayload(bad,true,0));
});
test('corrector conserva texto original y solo construye la clave',()=>{
 const draft=draftFromQuestion({...question,options:[' A ','B'],correct_answer:' A '});
 assert.equal(correctionAnswer(draft),' A ');assert.equal(correctionAnswer(toggleCorrect(draft,1,true)),'B');
});
test('contraseña administrativa opcional: no null, no vacía, 8–128, sin recortar',()=>{
 assert.equal(validUpdateUser({firstname:'Ana'}),true);assert.equal(validUpdateUser({new_password:'12345678'}),true);
 for(const value of [null,'','        ','1234567','a'.repeat(129),123,undefined])assert.equal(validUpdateUser({new_password:value}),false);
 assert.equal(validAdminPassword(' aaaaaa '),true);assert.equal(validAdminPassword('😀'.repeat(8)),true);assert.equal(validAdminPassword('😀'.repeat(7)),false);
 assert.deepEqual(legacyUpdatePayload({firstname:'Ana',new_password:'  clave123  '}),{firstname:'Ana',new_password:'  clave123  '});
 assert.equal(validUpdateUser({password:'12345678'}),false);assert.equal(validUpdateUser({confirm_password:'12345678'}),false);assert.equal(validUpdateUser({business_id:4,new_password:'12345678'}),false);
 assert.equal(validCreateUser({new_password:'12345678'}),false);
});
test('cliente preserva status HTTP 409 y mensaje, además de comportamiento 204',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async()=>new Response(JSON.stringify({message:'Ya hay intentos'}),{status:409});
  await assert.rejects(requestJson('/api/test'),e=>e instanceof AcademicApiError&&e.status===409&&e.message==='Ya hay intentos');
  globalThis.fetch=async()=>new Response(null,{status:204});assert.equal(await requestJson('/api/test'),null);
 }finally{globalThis.fetch=original;}
});
test('integración de editor: borradores separados, clave atómica, estados contextuales, conflicto y campos visibles',()=>{
 const editor=source('components/campus/course-module-block-editor.tsx');const styles=source('components/campus/course-modules.module.css');
 for(const pattern of [/\[editDraft,setEditDraft\]/,/\[correctionDraft,setCorrectionDraft\]/,/correct_answer:payload\.correct_answer/,/editState\?\.can_edit_questions&&<button/,/editState\?\.can_correct_answer&&<button/,/e\.status===409/,/lockedOptions disabled=\{busy\}/,/placeholder=\{`Escribe la opción/,/if\(result!==null\)/])assert.match(editor,pattern);
 assert.doesNotMatch(editor,/link\('quiz','blocks',block\.id,'results'\)/);assert.match(styles,/\.answerText input\{[^}]*border:1px solid/);assert.match(styles,/accent-color:var\(--tenant-primary\)/);
});
test('matrículas abre listado y mantiene métodos anidados y endpoints existentes',()=>{
 const s=source('components/campus/course-enrollments-manager.tsx');assert.match(s,/useState<'list'\|'enroll'>\('list'\)/);assert.match(s,/section==='enroll'&&<div/);assert.match(s,/tab==='existing'/);assert.match(s,/tab==='mass'/);assert.match(s,/tab==='list'/);assert.match(s,/existingBatchPayload\(courseId/);assert.match(s,/massiveBatchPayload\(courseId/);
});
test('reset opcional VISITOR, confirmación local, borrado de estado y BFF autenticado sin reflejo de errores',()=>{
 const ui=source('components/campus/admin-users.tsx');const route=source('app/api/users/[userId]/route.ts');
 for(const pattern of [/editor\.role\.code === "VISITOR"/,/newPassword !== confirmPassword/,/resetPassword && canResetPassword \? \{new_password:newPassword\}/,/function closeEditor\(\) \{ clearPassword\(\)/,/setConfirmPassword\(""\)/])assert.match(ui,pattern);
 assert.doesNotMatch(ui,/localStorage|sessionStorage/);
 assert.match(route,/authorizeUserAdmin\(request\)/);assert.match(route,/verifyMutationOrigin\(request\)/);assert.match(route,/input\.new_password !== undefined && \(userId === context\.currentUserId/);assert.match(route,/if \(input\.new_password !== undefined\)/);
});
