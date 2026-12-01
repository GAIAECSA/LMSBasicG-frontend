/** Proyección visual de los requisitos devueltos por FastAPI. No determina
 * elegibilidad ni cambia el progreso oficial. No asumir cuatro documentos:
 * el servicio devuelve los bloques obligatorios activos del curso. */
export function mdtDocumentProgress(documents:readonly {submitted:boolean}[]){
 const total=documents.length;
 const submitted=documents.filter(document=>document.submitted).length;
 return {total,submitted,pending:total-submitted,percent:total?Math.round(submitted*100/total):0};
}
export function shouldShowMdtReminder(code:'MOOC'|'MDT',section:string,pending:number,dismissed:boolean){
 return code==='MDT'&&section==='content'&&pending>0&&!dismissed;
}
