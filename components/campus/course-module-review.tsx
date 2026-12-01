'use client';
import { type Filters,reviewApi,reviewHref } from '@/lib/activity-review/transport';
import { readActivity,readDetail,KIND_LABEL } from '@/lib/activity-review/domain';
import { ReviewScope,useReview,useRead,Back,Refresh,ReadState } from './activity-review/shared';
import { Participants,ParticipantNav } from './activity-review/participants';
import { HomeworkReview } from './activity-review/homework';
import { QuizReview } from './activity-review/quiz';
import { SurveyReview } from './activity-review/survey';
import { ForumReview } from './activity-review/forum';
import css from './activity-review/activity-review.module.css';

type Props={courseId:number;blockId:number;enrollmentId?:number;filters:Filters};
function Content({courseId:c,blockId:b,enrollmentId:e,filters}:Props){
 const {revision,error}=useReview();
 const meta=useRead(e===undefined?reviewApi(c,b):null,v=>readActivity(v,c,b),revision);
 const detail=useRead(e!==undefined?reviewApi(c,b,'participants',e):null,v=>readDetail(v,c,b,e!),revision);
 const a=detail.data?.activity??meta.data;const back=reviewHref(c,b,undefined,{...filters,history:detail.data?.participant.read_only??filters.history});
 return <section className={css.page}><div className={css.row}><Back href={e!==undefined?back:`/campus/courses/${c}/modules`} label={e!==undefined?'Volver al listado':'Volver a Módulos y lecciones'}/><span className={css.grow}/><Refresh/></div><header className={css.heading}><p className="lms-eyebrow">REVISIÓN ACADÉMICA {a?`/ ${KIND_LABEL[a.kind]}`:''}</p><h1>{a?.title||'Revisar actividad'}</h1><p>{e!==undefined?'Consulta el resultado individual, sus evidencias y operaciones permitidas.':'Gestiona resultados y registros asistidos sin modificar el plan de calificación.'}</p>{a&&!a.is_active&&<p className={css.info}>Actividad inactiva. Se conservan sus resultados.</p>}</header>{error&&<p className={css.warning} role="alert">{error}</p>}<ReadState {...(e!==undefined?detail:meta)}/>{a&&e===undefined&&(a.kind==='forum'?<ForumReview activity={a}/>:<Participants activity={a} filters={filters}/>)}{detail.data&&<div className={css.stack}><ParticipantNav activity={detail.data.activity} participant={detail.data.participant} filters={filters}/>{detail.data.participant.read_only&&<p className={css.info}>Matrícula histórica: los resultados se conservan en modo de solo lectura.</p>}{detail.data.activity.kind==='homework'&&<HomeworkReview key={`${e}:${revision}`} detail={detail.data}/ >}{detail.data.activity.kind==='quiz'&&<QuizReview key={`${e}:${revision}`} detail={detail.data}/ >}{detail.data.activity.kind==='survey'&&<SurveyReview key={`${e}:${revision}`} detail={detail.data}/ >}</div>}</section>;
}
/** La ruta del campus monta una instancia distinta para cada matrícula. No hay formularios compartidos entre participantes. */
export function CourseModuleReview(props:Props){return <ReviewScope key={`${props.courseId}:${props.blockId}:${props.enrollmentId??'list'}`}><Content {...props}/></ReviewScope>;}
