/** Regresión de la presentación MDT. Las pruebas de código fuente verifican
 * los puntos de integración; el ciclo real del diálogo requiere prueba E2E. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mdtDocumentProgress,shouldShowMdtReminder} from '../lib/student-course/mdt-documents.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const docs=(count,submitted)=>Array.from({length:count},(_,i)=>({submitted:i<submitted}));
const course=read('components/campus/student-course.tsx');
const content=read('components/campus/student-course-content.tsx');
const reminder=read('components/campus/student-mdt-documents-reminder.tsx');
const activity=read('components/campus/student-course-activities.tsx');
const certificate=read('components/campus/student-course-certificate.tsx');
const route=read('app/campus/courses/[id]/[section]/page.tsx');
const domain=read('lib/student-course/domain.ts');
const styles=read('components/campus/student-course.module.css');

test('cuatro documentos: todos los estados y porcentaje documental',()=>{
 for(let n=0;n<=4;n++)assert.deepEqual(mdtDocumentProgress(docs(4,n)),{total:4,submitted:n,pending:4-n,percent:25*n});
});
test('cantidad variable y cero requisitos, sin inventar documentos',()=>{
 assert.deepEqual(mdtDocumentProgress([]),{total:0,submitted:0,pending:0,percent:0});
 assert.deepEqual(mdtDocumentProgress(docs(5,4)),{total:5,submitted:4,pending:1,percent:80});
 assert.deepEqual(mdtDocumentProgress(docs(3,1)),{total:3,submitted:1,pending:2,percent:33});
});
test('recordatorio solo en Contenido de MDT con pendientes',()=>{
 for(const code of ['MDT','MOOC'])for(const section of ['summary','documents','content','grades','certificate'])for(const pending of [0,1,2,3,4])for(const dismissed of [true,false]){
  assert.equal(shouldShowMdtReminder(code,section,pending,dismissed),code==='MDT'&&section==='content'&&pending>0&&!dismissed);
 }
});
test('cierre temporal, refresco de progreso y nueva entrada',()=>{
 assert.equal(shouldShowMdtReminder('MDT','content',3,false),true);
 assert.equal(shouldShowMdtReminder('MDT','content',3,true),false);
 assert.equal(shouldShowMdtReminder('MDT','content',2,true),false);
 assert.equal(shouldShowMdtReminder('MDT','content',2,false),true);
 assert.equal(shouldShowMdtReminder('MDT','content',0,false),false);
 assert.match(reminder,/useState\(false\)/);
 assert.match(reminder,/setDismissed\(true\)/);
 assert.doesNotMatch(reminder,/setDismissed\(false\)|localStorage|sessionStorage|document\.cookie|setTimeout/);
 assert.match(route,/key=\{`\$\{result\.user\.id\}:\$\{ws\.id\}:\$\{section\}`\}/);
});
test('pestaña en orden y guardia de ruta exclusiva STUDENT MDT',()=>{
 assert.match(course,/section:'summary'[\s\S]*?section:'documents'[\s\S]*?section:'content'/);
 assert.match(course,/tabs\.filter\(tab=>tab\.section!=='documents'\|\|code==='MDT'\)/);
 assert.match(route,/if\(ws\.role==='STUDENT'\)\{[\s\S]*?isStudentSection\(section,ws\.code\)/);
 assert.match(domain,/v!=='documents'\|\|code==='MDT'/);
 assert.match(route,/mayOpenSection\(ws\.code,ws\.role,section\)/);
});
test('formularios separados del contenido; no se condiciona la entrada a lecciones',()=>{
 assert.doesNotMatch(content,/StudentDocuments|overview\.documents/);
 assert.match(course,/section==='documents'&&code==='MDT'&&<StudentDocuments/);
 assert.match(course,/section==='content'&&<>\s*<StudentCourseContent/);
 assert.match(course,/code==='MDT'&&<StudentMdtDocumentsReminder/);
 assert.match(course,/loading&&!overview/);
 assert.match(content,/\['blocks',selected,'complete'\]/);
});
test('aviso accesible no persistente, único CTA y cierre por X o Escape',()=>{
 for(const pattern of [/showModal\(\)/,/element\.close\(\)/,/aria-labelledby=\{titleId\}/,/aria-describedby=\{descriptionId\}/,/onCancel=\{event=>\{event\.preventDefault\(\);dismiss\(\);\}\}/,/aria-label="Cerrar recordatorio de documentación MDT"/])assert.match(reminder,pattern);
 assert.equal((reminder.match(/<button\b/g)||[]).length,1);
 assert.equal((reminder.match(/<Link\b/g)||[]).length,1);
 assert.match(reminder,/href=\{`\/campus\/courses\/\$\{courseId\}\/documents`\}/);
 assert.match(reminder,/Ir a subir documentos/);
});
test('accesos desde resumen y certificado, sin modificar la elegibilidad',()=>{
 assert.match(course,/\/documents`\}>Ir a documentos/);
 assert.match(certificate,/missing_documents\.length>0&&[\s\S]*?\/documents`\}>Ir a subir documentos/);
 for(const field of ['academic_eligible','can_generate','can_download'])assert.match(certificate,new RegExp(`eligibility\\.${field}`));
});
test('carga PDF y relectura del estado autoritativo conservadas',()=>{
 assert.match(activity,/mdtDocumentProgress\(documents\)/);
 assert.match(activity,/isPdfFile\(f\)/);
 assert.match(activity,/if\(!doc\?\.available\)/);
 assert.match(activity,/\['homework',id,'submission'\],doc\.submitted\?'PUT':'POST',form/);
 assert.match(activity,/await onSaved\(\);setSuccess/);
 assert.match(course,/const current=await loadOverview\(courseId\);setOverview\(current\)/);
 assert.match(activity,/value=\{submitted\} max=\{total\}/);
 assert.match(activity,/no hay documentos obligatorios configurados/);
});
test('ámbar semántico independiente del tenant, progreso institucional y responsive',()=>{
 assert.match(styles,/\.mdtReminderIcon\{[^}]*background:#fff1d6/);
 assert.match(styles,/\.mdtReminderAction\{[^}]*background:#b45309;color:#fff/);
 assert.match(styles,/\.documentProgressBar::-webkit-progress-value\{background:var\(--tenant-primary\)/);
 assert.match(styles,/\.mdtReminder::backdrop/);
 assert.match(styles,/@media\(max-width:480px\)\{\.mdtReminder/);
});
