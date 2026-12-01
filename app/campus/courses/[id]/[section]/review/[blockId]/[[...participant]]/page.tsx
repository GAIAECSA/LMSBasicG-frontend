import { notFound, redirect } from 'next/navigation';
import { getCourseWorkspace } from '@/lib/course-workspace/server';
import { mayOpenSection } from '@/lib/course-workspace/navigation';
import { CourseModuleReview } from '@/components/campus/course-module-review';
import { positiveId, readFilters } from '@/lib/activity-review/transport';
export const metadata={title:'Revisión académica'};
export const dynamic='force-dynamic';
export default async function ActivityReviewPage({params,searchParams}:{params:Promise<{id:string;section:string;blockId:string;participant?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {id,section,blockId,participant}=await params;
 const course=Number(id),block=Number(blockId);
 if(section!=='modules'||!/^\d+$/.test(id)||!/^\d+$/.test(blockId)||!positiveId(course)||!positiveId(block))notFound();
 let enrollment:number|undefined;
 if(participant){if(participant.length!==2||participant[0]!=='participants'||!/^\d+$/.test(participant[1])||!positiveId(Number(participant[1])))notFound();enrollment=Number(participant[1]);}
 const ws=await getCourseWorkspace(course);
 if(ws.status==='unauthenticated')redirect('/login');
 if(ws.status==='pending')redirect('/policies');
 if(ws.status==='unavailable')return <p role="alert" className="lms-error">No se pudo comprobar el acceso al curso.</p>;
 if(ws.status!=='ready'||ws.workspace.role==='STUDENT'||!ws.workspace.code||!mayOpenSection(ws.workspace.code,ws.workspace.role,'modules'))notFound();
 const query=new URLSearchParams();for(const [key,value] of Object.entries(await searchParams))if(typeof value==='string')query.set(key,value);
 const filters=readFilters(query);
 return <CourseModuleReview key={`${course}:${block}:${enrollment??'list'}:${query}`} courseId={course} blockId={block} enrollmentId={enrollment} filters={filters}/>;
}
