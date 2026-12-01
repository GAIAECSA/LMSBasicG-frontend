import { positiveId } from './transport';
export type Kind='homework'|'quiz'|'survey'|'forum';
export type Activity={course_id:number;block_id:number;kind:Kind;title:string;is_active:boolean;max_attempts?:number;has_unsupported_questions?:boolean;question_count?:number;survey_id?:number|null;audience?:string;topic_id?:number|null;is_closed?:boolean};
export type Participant={enrollment_id:number;enrollment_status:string;enrollment_deleted:boolean;user_id:number;firstname:string;lastname:string;username:string;email:string|null;role:string;name:string;is_current:boolean;read_only:boolean;result_status:string;result_count:number;assisted_count:number;reserved:number;best_grade?:string|number|null;graded_count?:number;submitted_count?:number;open_count?:number;assisted_open?:number;file_count?:number;text_count?:number;remaining_attempts?:number;can_assist:boolean;can_resume_assisted?:boolean};
export type Page={total:number;page:number;page_size:number};
export type ParticipantPage=Page&{activity:Activity;items:Participant[];status_counts:Record<string,number>};
export type Attachment={id:number;original_filename:string;content_type:string;size:number;preview_url?:string|null};
export type Homework={id:number;enrollment_id:number;lesson_block_id:number;comment:string|null;teacher_feedback:string|null;score:string|number|null;status:string;created_at:string;updated_at:string;assisted:boolean;attachments:Attachment[]};
export type Question={id:number;question:string;question_type:string;options?:unknown;answer?:unknown;required?:boolean;order?:number;display_order?:number;deleted?:boolean};
export type QuizQuestion=Question&{answer_id:number;correct_answer?:unknown;value:string|number;effective_value:string|number;score_awarded:string|number;is_correct:boolean|null;snapshot_available:boolean};
export type Attempt={id:number;enrollment_id:number;lesson_block_id:number;attempt_number:number;status:string;score:string|number|null;is_passed:boolean|null;manual_score_override:string|number|null;assisted:boolean;started_at:string;submitted_at:string|null};
export type AttemptReview=Attempt&{participant:Participant;questions:QuizQuestion[];can_override:boolean;can_grade_legacy:boolean};
export type OpenAttempt={id:number;status:string;assisted:boolean;questions:Question[]};
export type SurveyResponse={id:number;submitted_at:string;assisted:boolean;questions:Question[]};
export type Detail={activity:Activity;participant:Participant;submissions?: (Homework|SurveyResponse)[];can_grade?:boolean;attempts?:Attempt[];questions?:Question[]};
export type Post={id:number;parent_id:number|null;enrollment_id:number;author_user_id:number;author_name:string;role:string;historical:boolean;comment:string;is_hidden:boolean;effective_hidden:boolean;assisted:boolean;created_at:string;updated_at:string};
export type Thread={root_id:number;posts:Post[]};
export type Conversation=Page&{activity:Activity;topic:{id:number;title:string;description:string;is_closed:boolean};threads:Thread[];post_count:number;participant_count:number};
export type Audit=Page&{items:{id:number;enrollment_id:number;operator_user_id:number;operator_name:string;action:string;resource_id:number;reason:string;evidence_source:string;details:Record<string,unknown>;created_at:string}[]};
export const KIND_LABEL:Record<Kind,string>={homework:'Tarea',quiz:'Quiz / Prueba',survey:'Encuesta',forum:'Foro'};
export const STATUS:Record<string,string>={SIN_ENTREGA:'Sin entrega',ENTREGADO:'Por calificar',CALIFICADO:'Calificado',NO_DISPONIBLE:'No disponible',INCONSISTENTE:'Inconsistente',SIN_INICIAR:'Sin iniciar',EN_PROGRESO:'En progreso',PENDIENTE:'Pendiente',RESPONDIDA:'Respondida',SIN_PUBLICACIONES:'Sin publicaciones',PARTICIPA:'Participa'};
export const STATUS_BY_KIND:Record<Kind,string[]>={homework:['SIN_ENTREGA','ENTREGADO','CALIFICADO','NO_DISPONIBLE','INCONSISTENTE'],quiz:['SIN_INICIAR','EN_PROGRESO','ENTREGADO','CALIFICADO'],survey:['PENDIENTE','RESPONDIDA','NO_DISPONIBLE','INCONSISTENTE'],forum:['SIN_PUBLICACIONES','PARTICIPA']};
export const EVIDENCE:Record<string,string>={PAPER:'Documento en papel',VERBAL:'Registro verbal',ADMINISTRATIVE:'Intervención administrativa'};
// PostgreSQL envía fechas con zona; SQLite de pruebas puede omitirla. Interpretar esas fechas UTC.
export const dateText=(v:string|null|undefined)=>{if(!v)return '—';const date=new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(v)?v:`${v}Z`);return Number.isNaN(date.getTime())?'—':date.toLocaleString('es-EC',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guayaquil'});};
export const noteText=(v:string|number|null|undefined)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?'—':`${Number(v).toFixed(2)} / 10`;
export function parseScore(raw:string,optional=false,max=10):number|null{
 if(!raw.trim()&&optional)return null;
 const n=Number(raw);if(!/^\d+(?:\.\d{1,2})?$/.test(raw.trim())||!Number.isFinite(n)||n<0||n>max)throw Error(`Ingresa una nota entre 0 y ${max}, con hasta dos decimales.`);return n;
}
export function gradeFields(row:Pick<Homework,'score'|'teacher_feedback'>){return {score:row.score==null?'':String(row.score),feedback:row.teacher_feedback??''};}
export function homeworkGradePayload(score:string,feedback:string){return {score:parseScore(score),feedback:feedback.trim()||null};}
export function answerText(v:unknown):string{
 if(v===null||v===undefined||v===''||(Array.isArray(v)&&!v.length))return 'Sin respuesta';
 if(typeof v==='boolean')return v?'Verdadero':'Falso';
 if(typeof v==='string'||typeof v==='number')return String(v);
 if(Array.isArray(v))return v.map(answerText).join(' · ');
 return 'Formato histórico no disponible';
}
export function optionsFor(q:Question):unknown[]{return q.question_type==='TRUE_FALSE'?[true,false]:Array.isArray(q.options)?q.options:[];}
export function selected(v:unknown,option:unknown){return Array.isArray(v)?v.some(x=>x===option):v===option;}
export const answered=(v:unknown)=>v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length>0)&&(!(typeof v==='string')||v.trim().length>0);
export function surveyPayload(questions:Question[],answers:Record<number,unknown>){const result:Record<number,unknown>={};for(const q of questions){const v=answers[q.id];if(q.required&&!answered(v))throw Error(`Falta responder: ${q.question}`);if(answered(v))result[q.id]=v;}return result;}
export function validateHomeworkFiles(files:Pick<File,'size'>[]){if(files.length>5||files.some(f=>f.size>25*1024*1024)||files.reduce((n,f)=>n+f.size,0)>25*1024*1024)throw Error('Máximo 5 archivos y 25 MiB en total (límite de transporte actual).');}
export function evidencePayload(reason:string,source:string,survey=false){if(reason.trim().length<10||reason.trim().length>3000)throw Error('El motivo debe contener entre 10 y 3000 caracteres.');if(!(source in EVIDENCE)||(survey&&source==='ADMINISTRATIVE'))throw Error('Selecciona un origen de evidencia permitido.');return {reason:reason.trim(),evidence_source:source};}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function ensure(ok:unknown):asserts ok{if(!ok)throw Error('Respuesta de revisión inválida o no corresponde a la selección.');}
export function readActivity(v:unknown,course:number,block:number):Activity{ensure(obj(v)&&v.course_id===course&&v.block_id===block&&typeof v.title==='string'&&typeof v.is_active==='boolean'&&['homework','quiz','survey','forum'].includes(String(v.kind)));return v as unknown as Activity;}
function readPerson(v:unknown):Participant{ensure(obj(v)&&positiveId(v.enrollment_id)&&typeof v.name==='string'&&typeof v.read_only==='boolean'&&typeof v.is_current==='boolean'&&v.read_only===!v.is_current&&typeof v.can_assist==='boolean'&&typeof v.result_status==='string'&&typeof v.result_count==='number');return v as unknown as Participant;}
function pageShape(v:unknown):asserts v is Record<string,unknown>{ensure(obj(v)&&typeof v.total==='number'&&positiveId(v.page)&&positiveId(v.page_size));}
export function readParticipants(v:unknown,course:number,block:number):ParticipantPage{pageShape(v);readActivity(v.activity,course,block);ensure(Array.isArray(v.items)&&obj(v.status_counts));const items=v.items.map(readPerson);ensure(new Set(items.map(p=>p.enrollment_id)).size===items.length);return {...v,items} as unknown as ParticipantPage;}
export function readDetail(v:unknown,course:number,block:number,enrollment:number):Detail{
 ensure(obj(v));const a=readActivity(v.activity,course,block);const p=readPerson(v.participant);ensure(p.enrollment_id===enrollment);
 if(a.kind==='homework'){ensure(typeof v.can_grade==='boolean'&&Array.isArray(v.submissions)&&v.submissions.every(x=>obj(x)&&positiveId(x.id)&&x.enrollment_id===enrollment&&x.lesson_block_id===block&&Array.isArray(x.attachments)&&x.attachments.every(y=>obj(y)&&positiveId(y.id)&&typeof y.original_filename==='string')));}
 if(a.kind==='quiz'){ensure(Array.isArray(v.attempts)&&v.attempts.every(x=>obj(x)&&positiveId(x.id)&&x.enrollment_id===enrollment&&x.lesson_block_id===block));}
 if(a.kind==='survey'){ensure(Array.isArray(v.submissions)&&v.submissions.every(x=>obj(x)&&positiveId(x.id)&&Array.isArray(x.questions))&&Array.isArray(v.questions));}
 return v as unknown as Detail;
}
export function readAttempt(v:unknown,block:number,enrollment:number,id:number):AttemptReview{ensure(obj(v)&&v.id===id&&v.lesson_block_id===block&&v.enrollment_id===enrollment&&readPerson(v.participant).enrollment_id===enrollment&&Array.isArray(v.questions)&&v.questions.every(q=>obj(q)&&positiveId(q.id)&&positiveId(q.answer_id)));return v as unknown as AttemptReview;}
export function readOpenAttempt(v:unknown,id:number):OpenAttempt{ensure(obj(v)&&v.id===id&&v.assisted===true&&v.status==='EN_PROGRESO'&&Array.isArray(v.questions)&&v.questions.every(q=>obj(q)&&positiveId(q.id)));return v as unknown as OpenAttempt;}
export function readConversation(v:unknown,course:number,block:number):Conversation{pageShape(v);ensure(readActivity(v.activity,course,block).kind==='forum'&&obj(v.topic)&&Array.isArray(v.threads)&&v.threads.every(t=>obj(t)&&positiveId(t.root_id)&&Array.isArray(t.posts)&&t.posts.every(p=>obj(p)&&positiveId(p.id)&&typeof p.comment==='string')));return v as unknown as Conversation;}
export function readEvents(v:unknown):Audit{pageShape(v);ensure(Array.isArray(v.items));return v as unknown as Audit;}
/** Orden DFS iterativo. Los huérfanos/ciclos se muestran una vez como moderación histórica. */
export function flattenThread(thread:Thread):{post:Post;depth:number}[]{const byId=new Map(thread.posts.map(p=>[p.id,p]));const children=new Map<number,Post[]>();for(const p of thread.posts){if(p.parent_id!==null&&byId.has(p.parent_id)){const list=children.get(p.parent_id)||[];list.push(p);children.set(p.parent_id,list);}}
 const seen=new Set<number>();const out:{post:Post;depth:number}[]=[];
 const walk=(start:Post)=>{const pending=[{post:start,depth:0}];while(pending.length){const item=pending.pop()!;if(seen.has(item.post.id))continue;seen.add(item.post.id);out.push(item);for(const c of [...(children.get(item.post.id)||[])].reverse())pending.push({post:c,depth:item.depth+1});}};
 const root=byId.get(thread.root_id);if(root)walk(root);for(const p of thread.posts)if(!seen.has(p.id))walk(p);return out;
}
