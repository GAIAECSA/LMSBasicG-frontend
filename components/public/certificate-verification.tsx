import { AlertCircle, CalendarDays, Clock3, FileBadge2, FileText, GraduationCap, ShieldCheck, UserRound } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import type { TenantPublic } from "@/lib/tenant/types";
import { certificatePdfPath, formatIssuedOn, type VerificationResult } from "@/lib/certificates/verification";
import styles from "./certificate-verification.module.css";

const states = {
  valid: { title: "Certificado válido", message: "El certificado se encuentra registrado correctamente.", icon: ShieldCheck, tone: "success" },
  revoked: { title: "Certificado revocado", message: "La institución emisora ha invalidado este certificado. El documento no tiene validez.", icon: AlertCircle, tone: "danger" },
  pending: { title: "Certificado no emitido", message: "El certificado todavía no ha sido emitido oficialmente.", icon: Clock3, tone: "warning" },
  invalid: { title: "Certificado inválido", message: "El certificado consultado no cuenta con validez.", icon: AlertCircle, tone: "danger" },
  missing: { title: "Certificado no encontrado", message: "No se encontró un certificado asociado al código proporcionado.", icon: AlertCircle, tone: "neutral" },
  unavailable: { title: "Verificación no disponible", message: "No fue posible comprobar el certificado. Intente nuevamente más tarde.", icon: AlertCircle, tone: "neutral" },
} as const;

function IdentityIcon() {
  return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="8" cy="10" r="2"/><path d="M4.7 16a3.4 3.4 0 0 1 6.6 0M14 9h5M14 13h5"/></svg>;
}

/** Componente de servidor: solo presenta la vigencia efectiva de FastAPI. */
export function CertificateVerification({ tenant, result }: { tenant: TenantPublic; result: VerificationResult }) {
  const status = states[result.state];
  const StatusIcon = status.icon;
  const detail = result.state === "valid" ? result.details : null;
  const rows = detail ? [
    { label: "Nombres y Apellidos", value: detail.student_name, Icon: UserRound },
    { label: "Documento de Identidad", value: detail.idnumber, Icon: IdentityIcon },
    { label: "Curso", value: detail.course_name, Icon: GraduationCap },
    { label: "Horas de Capacitación", value: detail.duration_hours === null ? null : `${detail.duration_hours} ${detail.duration_hours === 1 ? "hora" : "horas"}`, Icon: Clock3 },
    { label: "Número de Certificado", value: detail.certificate_code, Icon: FileBadge2 },
    { label: "Fecha de Emisión", value: formatIssuedOn(detail.issued_on), Icon: CalendarDays },
  ] : [];

  return <div className={styles.page}>
    <header className={styles.header}>
      <div className={styles.brand}>
        <BrandLogo name={tenant.name} logoUrl={tenant.logoUrl} />
        <div className={styles.brandText}><strong>{tenant.name}</strong><span>Verificación de certificados</span></div>
      </div>
    </header>
    <main className={styles.main}>
      <article className={styles.card} aria-labelledby="certificate-status">
        <div className={styles.statusWrap}>
          <div className={styles.status} data-tone={status.tone}>
            <StatusIcon size={36} strokeWidth={2} aria-hidden="true" />
            <div><h1 id="certificate-status">{status.title}</h1><p>{status.message}</p></div>
          </div>
        </div>
        {detail ? <>
          <dl className={styles.details}>
            {rows.map(({ label, value, Icon }) => <div className={styles.detail} key={label}>
              <dt><span className={styles.icon} aria-hidden="true"><Icon /></span>{label}</dt>
              <dd>{value?.trim() || "No disponible"}</dd>
            </div>)}
          </dl>
          <div className={styles.actions}>
            {detail.pdf_available ? <a className={styles.pdfButton} href={certificatePdfPath(detail.certificate_code)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
              <FileText size={21} aria-hidden="true" /> Ver certificado PDF <span className={styles.srOnly}>(se abre en otra pestaña)</span>
            </a> : <p className={styles.notice}>El certificado es válido, pero su archivo PDF no está disponible en este momento.</p>}
          </div>
        </> : <div className={styles.actions}><p className={styles.notice}>El documento PDF no está disponible para consulta pública.</p></div>}
      </article>
    </main>
  </div>;
}
