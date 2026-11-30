/** Contrato exclusivo de verificación pública AUTOMATIC (sin sesión). */
export type CertificateDetails = {
  certificate_code: string;
  status: "EMITIDO" | "REVOCADO" | "PENDIENTE";
  is_valid: boolean;
  student_name: string | null;
  idnumber: string | null;
  course_name: string | null;
  duration_hours: number | null;
  issued_on: string | null;
  pdf_available: boolean;
};

export type VerificationResult =
  | { state: "valid"; details: CertificateDetails }
  | { state: "revoked" | "pending" | "invalid" | "missing" | "unavailable" };

export const verificationHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export function validCertificateCode(code: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(code);
}

export function verificationEndpoint(base: string, domain: string, code: string, operation: "details" | "pdf"): string {
  // domain procede del tenant resuelto por Host, nunca de searchParams.
  return `${base}/api/v1/certificates/verify/${encodeURIComponent(code)}/${operation}?domain=${encodeURIComponent(domain)}`;
}

export function certificatePdfPath(code: string): string {
  return `/certificates/verify/${encodeURIComponent(code)}/pdf`;
}

export function formatIssuedOn(value: string | null): string {
  // issued_on ya es fecha calendario Ecuador. No reinterpretar en UTC/local.
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "No disponible";
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return "No disponible";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function nullableText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function interpretDetails(payload: unknown, requestedCode: string): VerificationResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return { state: "unavailable" };
  const data = payload as Record<string, unknown>;
  if (data.certificate_code !== requestedCode || typeof data.is_valid !== "boolean") return { state: "unavailable" };
  // Nunca pasar datos personales de respuestas no vigentes a presentación.
  if (data.status === "REVOCADO") return { state: "revoked" };
  if (data.status === "PENDIENTE") return { state: "pending" };
  if (data.status !== "EMITIDO") return { state: "unavailable" };
  if (!data.is_valid) return { state: "invalid" };
  if (!nullableText(data.student_name) || !nullableText(data.idnumber) || !nullableText(data.course_name) ||
      !nullableText(data.issued_on) || typeof data.pdf_available !== "boolean" ||
      !(data.duration_hours === null || (typeof data.duration_hours === "number" && Number.isInteger(data.duration_hours) && data.duration_hours >= 0))) {
    return { state: "unavailable" };
  }
  // Lista explícita de campos: no propagar extras futuros del backend.
  return { state: "valid", details: {
    certificate_code: requestedCode, status: "EMITIDO", is_valid: true,
    student_name: data.student_name, idnumber: data.idnumber, course_name: data.course_name,
    duration_hours: data.duration_hours, issued_on: data.issued_on, pdf_available: data.pdf_available,
  } };
}

export async function getVerification(base: string, domain: string, code: string, fetcher: typeof fetch = fetch): Promise<VerificationResult> {
  if (!validCertificateCode(code)) return { state: "missing" };
  try {
    const response = await fetcher(verificationEndpoint(base, domain, code, "details"), {
      cache: "no-store", redirect: "error", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return { state: "missing" };
    if (!response.ok) return { state: "unavailable" };
    return interpretDetails(await response.json(), code);
  } catch { return { state: "unavailable" }; }
}

/** Errores navegables, sin JSON ni mensajes internos; HTML fijo sin interpolar datos del usuario. */
export function pdfError(status: number): Response {
  const message = status === 404
    ? "El certificado no está vigente o su archivo no está disponible."
    : "No fue posible abrir el documento. Intente nuevamente más tarde.";
  return new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>PDF no disponible</title></head><body style="font:16px system-ui,sans-serif;margin:0;background:#f4f6f9;color:#142236"><main style="max-width:34rem;margin:12vh auto;padding:24px"><h1>PDF no disponible</h1><p>${message}</p><p><a href="./">Volver a la verificación</a></p></main></body></html>`, {
    status, headers: { ...verificationHeaders, "Content-Type": "text/html; charset=utf-8" },
  });
}

/** Proxy estrecho: FastAPI comprueba vigencia en CADA GET, incluido Range.
 * No reenviar credenciales ni respuestas arbitrarias del upstream. Streaming sin buffer.
 */
export async function getPublicPdf(base: string, domain: string, code: string, range: string | null, fetcher: typeof fetch = fetch): Promise<Response> {
  if (!validCertificateCode(code)) return pdfError(404);
  try {
    const headers = new Headers({ Accept: "application/pdf", "Accept-Encoding": "identity" });
    if (range) headers.set("Range", range);
    const upstream = await fetcher(verificationEndpoint(base, domain, code, "pdf"), {
      cache: "no-store", redirect: "error", headers, signal: AbortSignal.timeout(120000),
    });
    const output = new Headers(verificationHeaders);
    if (upstream.status === 416) {
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) output.set("Content-Range", contentRange);
      await upstream.body?.cancel();
      return new Response(null, { status: 416, headers: output });
    }
    if (upstream.status !== 200 && upstream.status !== 206) {
      await upstream.body?.cancel();
      return pdfError([403, 404].includes(upstream.status) ? 404 : 503);
    }
    if (!upstream.body || upstream.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/pdf" ||
        (upstream.status === 206 && !upstream.headers.get("content-range"))) {
      await upstream.body?.cancel();
      return pdfError(502);
    }
    output.set("Content-Type", "application/pdf");
    output.set("Content-Disposition", 'inline; filename="certificate.pdf"');
    for (const name of ["accept-ranges", "content-range", "content-length"]) {
      // fetch puede descomprimir una respuesta; no anunciar longitud codificada.
      if (name === "content-length" && upstream.headers.has("content-encoding")) continue;
      const value = upstream.headers.get(name);
      if (value !== null) output.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: output });
  } catch { return pdfError(503); }
}
