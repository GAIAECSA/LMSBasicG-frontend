'use client';
import {useEffect,useId,useRef,useState} from 'react';
import Link from 'next/link';
import {AlertTriangle,ArrowRight,FileUp,X} from 'lucide-react';
import type {StudentOverview} from '@/lib/student-course/domain';
import {mdtDocumentProgress,shouldShowMdtReminder} from '@/lib/student-course/mdt-documents';
import css from './student-course.module.css';

/** Se monta exclusivamente al entrar a Contenido. Cerrar el diálogo no cambia
 * el expediente ni los permisos. El cierre vive únicamente en esta visita;
 * las actualizaciones de progreso no vuelven a abrirlo. */
export function StudentMdtDocumentsReminder({courseId,overview}:{courseId:number;overview:StudentOverview}){
 const [dismissed,setDismissed]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const titleId=useId(),descriptionId=useId();
 const {submitted,total,pending}=mdtDocumentProgress(overview.documents);
 const visible=shouldShowMdtReminder(overview.course.code,'content',pending,dismissed);
 useEffect(()=>{
  const element=dialog.current;
  if(!visible||!element)return;
  if(!element.open)element.showModal();
  // También libera el top layer y el foco cuando el usuario cambia de sección.
  // No manejar onClose como dismiss: Strict Mode hace cleanup y setup de prueba.
  return()=>{if(element.open)element.close();};
 },[visible]);
 const dismiss=()=>{dialog.current?.close();setDismissed(true);};
 if(!visible)return null;
 return <dialog ref={dialog} className={css.mdtReminder} aria-labelledby={titleId} aria-describedby={descriptionId}
  onCancel={event=>{event.preventDefault();dismiss();}}>
  <div className={css.mdtReminderHeader}>
   <span className={css.mdtReminderIcon}><AlertTriangle size={26} aria-hidden="true"/></span>
   <button type="button" className={css.mdtReminderClose} aria-label="Cerrar recordatorio de documentación MDT" autoFocus onClick={dismiss}><X size={21} aria-hidden="true"/></button>
  </div>
  <h2 id={titleId}>Tienes documentación pendiente</h2>
  <p id={descriptionId}>Para este curso es necesario entregar la documentación obligatoria para el proceso de emisión del certificado del Ministerio del Trabajo (MDT).</p>
  <div className={css.mdtReminderProgress}>
   <div className={css.documentProgressHead}><span><FileUp size={18} aria-hidden="true"/> Documentos entregados</span><strong>{submitted} de {total}</strong></div>
   <progress className={css.mdtReminderProgressBar} value={submitted} max={total} aria-label={`Documentos entregados: ${submitted} de ${total}`}/>
   <p>{pending===1?'Te falta 1 documento.':`Te faltan ${pending} documentos.`}</p>
  </div>
  <p>Podrás continuar con tus lecciones normalmente. Recuerda completar tu expediente antes de finalizar el curso.</p>
  <Link className={css.mdtReminderAction} href={`/campus/courses/${courseId}/documents`} onClick={dismiss}>Ir a subir documentos <ArrowRight size={18} aria-hidden="true"/></Link>
 </dialog>;
}
