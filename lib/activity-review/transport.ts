/** Rutas cerradas y parámetros de lectura: no aceptar URLs arbitrarias del backend. */
export const positiveId=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
export type Filters={history:boolean;search:string;role:string;status:string;page:number};
export function readFilters(params:URLSearchParams):Filters{
 const page=Number(params.get('page')||1);
 const role=params.get('role')||'';
 return {history:params.get('history')==='true',search:(params.get('search')||'').trim().slice(0,100),role:['STUDENT','TEACHER'].includes(role)?role:'',status:(params.get('status')||'').slice(0,30),page:positiveId(page)?Math.min(page,100000):1};
}
export function filterQuery(f:Filters){const p=new URLSearchParams({history:String(f.history),page:String(f.page)});if(f.search)p.set('search',f.search);if(f.role)p.set('role',f.role);if(f.status)p.set('status',f.status);return p.toString();}
export function reviewHref(course:number,block:number,enrollment?:number,filters?:Filters){
 return `/campus/courses/${course}/modules/review/${block}${enrollment?`/participants/${enrollment}`:''}${filters?`?${filterQuery(filters)}`:''}`;
}
export const reviewApi=(course:number,block:number,...parts:(number|string)[])=>`/api/course-modules/${course}/review/${block}${parts.length?'/'+parts.map(encodeURIComponent).join('/'):''}`;
export function reviewQuery(segments:string[],input:URLSearchParams){
 if(segments.length!==3)return '';
 const leaf=segments[2];const result=new URLSearchParams();
 if(leaf==='participants'){const f=readFilters(input);for(const [k,v] of new URLSearchParams(filterQuery(f)))result.set(k,v);result.set('page_size','20');}
 if(leaf==='threads'||leaf==='events'){
  result.set('page',String(readFilters(input).page));result.set('page_size',leaf==='threads'?'10':'20');
  if(leaf==='events')for(const key of ['enrollment_id','resource_id']){const id=Number(input.get(key));if(positiveId(id))result.set(key,String(id));}
 }
 return result.toString();
}
/** Only safe raster/PDF content, no SVG/HTML. Preserve Range status and headers. */
export function academicPreviewHeaders(response:Response):Headers|null{
 const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(response.status!==416&&!['application/pdf','image/jpeg','image/png','image/webp'].includes(type))return null;
 const h=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','Content-Type':response.status===416?'application/octet-stream':type});
 // No reenviar cookies, redirecciones ni cabeceras del proveedor de almacenamiento.
 for(const k of ['Content-Disposition','Content-Length','Content-Range','Accept-Ranges']){const v=response.headers.get(k);if(v)h.set(k,v);}
 return h;
}
export function attachmentHref(course:number,id:number,preview=false){return `/api/course-modules/${course}/homework/attachments/${id}/${preview?'academic-preview':'download'}`;}
