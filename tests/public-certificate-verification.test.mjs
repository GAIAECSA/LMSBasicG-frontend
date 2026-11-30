import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validCertificateCode, verificationEndpoint, certificatePdfPath, formatIssuedOn,
  interpretDetails, getVerification, getPublicPdf, verificationHeaders } from "../lib/certificates/verification.ts";

const code = "CERT-ABC123";
const base = "http://backend:9000";
const domain = "academia.example";
const fixture = { certificate_code: code, status: "EMITIDO", is_valid: true,
  student_name: "Persona Ejemplo", idnumber: "0000000001", course_name: "Curso Ejemplo",
  duration_hours: 40, issued_on: "2026-11-29", pdf_available: true };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

test("contrato público: solo seis campos y metadatos permitidos, cédula conserva ceros", () => {
  const result = interpretDetails({ ...fixture, final_grade: 10, file_url: "/private-files/test" }, code);
  assert.deepEqual(result, { state: "valid", details: fixture });
  assert.equal(result.details.idnumber, "0000000001");
});

test("estados no vigentes no propagan información personal ni PDF aunque el upstream los envíe", () => {
  for (const [status, is_valid, state] of [["REVOCADO", true, "revoked"], ["PENDIENTE", true, "pending"], ["EMITIDO", false, "invalid"]]) {
    assert.deepEqual(interpretDetails({ ...fixture, status, is_valid }, code), { state });
  }
});

test("contratos incorrectos no se presentan como válidos", () => {
  for (const bad of [null, [], {}, { ...fixture, certificate_code: "CERT-OTRO" }, { ...fixture, status: "OTRO" },
    { ...fixture, is_valid: "true" }, { ...fixture, idnumber: 1 }, { ...fixture, duration_hours: "40" }, { ...fixture, pdf_available: undefined }]) {
    assert.deepEqual(interpretDetails(bad, code), { state: "unavailable" });
  }
});

test("un certificado válido sin PDF o datos históricos conserva su vigencia", () => {
  const data = { ...fixture, issued_on: null, duration_hours: null, idnumber: null, pdf_available: false };
  assert.deepEqual(interpretDetails(data, code), { state: "valid", details: data });
});

test("fecha calendario Ecuador se formatea sin desfase de día ni fechas inventadas", () => {
  assert.equal(formatIssuedOn("2026-11-29"), "29/11/2026");
  assert.equal(formatIssuedOn("2024-02-29"), "29/02/2024");
  for (const value of [null, "2026-02-30", "2026-13-01", "2026-11-29T00:00:00Z"]) assert.equal(formatIssuedOn(value), "No disponible");
});

test("código limitado a formato backend; rutas sin inyección de query o segmentos", () => {
  assert.ok(validCertificateCode(code));
  for (const bad of ["", "a/b", "a?domain=otro", "..", "a%2Fb", "x".repeat(129)]) assert.ok(!validCertificateCode(bad));
  assert.equal(certificatePdfPath(code), `/certificates/verify/${code}/pdf`);
  assert.equal(verificationEndpoint(base, domain, code, "details"), `${base}/api/v1/certificates/verify/${code}/details?domain=${domain}`);
});

test("consulta SSR usa contrato details, tenant resuelto, sin sesión, sin caché ni redirecciones", async () => {
  const result = await getVerification(base, domain, code, async (url, options) => {
    assert.equal(url, verificationEndpoint(base, domain, code, "details"));
    assert.equal(options.cache, "no-store"); assert.equal(options.redirect, "error");
    assert.deepEqual(options.headers, { Accept: "application/json" });
    return json(fixture);
  });
  assert.equal(result.state, "valid");
});

test("404, errores de infraestructura y códigos malformados se diferencian", async () => {
  assert.deepEqual(await getVerification(base, domain, code, async () => json({}, 404)), { state: "missing" });
  for (const status of [401, 403, 429, 500, 503]) assert.deepEqual(await getVerification(base, domain, code, async () => json({}, status)), { state: "unavailable" });
  assert.deepEqual(await getVerification(base, domain, code, async () => { throw Error("network"); }), { state: "unavailable" });
  assert.deepEqual(await getVerification(base, domain, code, async () => new Response("invalid JSON")), { state: "unavailable" });
  let called = false;
  assert.deepEqual(await getVerification(base, domain, "../x", async () => { called = true; }), { state: "missing" });
  assert.equal(called, false);
});

function assertProtected(response) {
  for (const [key, value] of Object.entries(verificationHeaders)) assert.equal(response.headers.get(key), value);
}

test("PDF inline 200, streaming, sin cookies ni rutas internas", async () => {
  const pdf = await getPublicPdf(base, domain, code, null, async (url, options) => {
    assert.equal(url, verificationEndpoint(base, domain, code, "pdf"));
    assert.equal(options.cache, "no-store"); assert.equal(options.redirect, "error");
    assert.equal(options.headers.get("cookie"), null); assert.equal(options.headers.get("authorization"), null);
    return new Response("%PDF-example", { headers: { "Content-Type": "application/pdf", "Content-Length": "12", "Accept-Ranges": "bytes", "Set-Cookie": "secret=x", "X-Storage-Path": "/private-files/test" } });
  });
  assert.equal(pdf.status, 200); assert.equal(await pdf.text(), "%PDF-example");
  assert.equal(pdf.headers.get("content-disposition"), 'inline; filename="certificate.pdf"');
  assert.equal(pdf.headers.get("content-length"), "12"); assert.equal(pdf.headers.get("accept-ranges"), "bytes");
  assert.equal(pdf.headers.get("set-cookie"), null); assert.equal(pdf.headers.get("x-storage-path"), null); assertProtected(pdf);
});

test("visor PDF: Range se reenvía y 206/416 conservan Content-Range", async () => {
  const partial = await getPublicPdf(base, domain, code, "bytes=0-4", async (_, options) => {
    assert.equal(options.headers.get("range"), "bytes=0-4");
    return new Response("%PDF-", { status: 206, headers: { "Content-Type": "application/pdf", "Content-Range": "bytes 0-4/100", "Content-Length": "5", "Accept-Ranges": "bytes" } });
  });
  assert.equal(partial.status, 206); assert.equal(partial.headers.get("content-range"), "bytes 0-4/100");
  assert.equal(await partial.text(), "%PDF-"); assertProtected(partial);
  const badRange = await getPublicPdf(base, domain, code, "bytes=1000-", async () => new Response("error", { status: 416, headers: { "Content-Range": "bytes */100" } }));
  assert.equal(badRange.status, 416); assert.equal(badRange.headers.get("content-range"), "bytes */100"); assertProtected(badRange);
});

test("cada acceso PDF reconsulta backend: revocación bloquea, renovación usa nuevo archivo", async () => {
  let status = 200, document = "%PDF-old", calls = 0;
  const fetcher = async () => { calls++; return status === 200 ? new Response(document, { headers: { "Content-Type": "application/pdf" } }) : json({ detail: "private info" }, status); };
  assert.equal(await (await getPublicPdf(base, domain, code, null, fetcher)).text(), "%PDF-old");
  status = 404;
  const revoked = await getPublicPdf(base, domain, code, null, fetcher);
  assert.equal(revoked.status, 404); assert.match(await revoked.text(), /PDF no disponible/); assertProtected(revoked);
  status = 200; document = "%PDF-new";
  assert.equal(await (await getPublicPdf(base, domain, code, null, fetcher)).text(), "%PDF-new");
  assert.equal(calls, 3);
});

test("PDF inválido o fallo del backend no expone respuestas JSON ni HTML ajeno", async () => {
  for (const [fetcher, expected] of [[async () => json({ secret: "hidden" }, 503), 503], [async () => json({ secret: "hidden" }), 502],
    [async () => new Response("bad", { status: 206, headers: { "Content-Type": "application/pdf" } }), 502], [async () => { throw Error("hidden"); }, 503]]) {
    const response = await getPublicPdf(base, domain, code, null, fetcher);
    assert.equal(response.status, expected); assert.match(response.headers.get("content-type"), /text\/html/);
    assert.doesNotMatch(await response.text(), /hidden/); assertProtected(response);
  }
});

test("página y proxy están fuera del campus, usan Host y protección limitada a su ruta", () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
  const page = read("app/certificates/verify/[code]/page.tsx");
  const pdf = read("app/certificates/verify/[code]/pdf/route.ts");
  const ui = read("components/public/certificate-verification.tsx");
  const css = read("components/public/certificate-verification.module.css");
  const config = read("next.config.ts");
  assert.match(page, /resolveTenant\(\)/); assert.match(page, /tenant\.tenantDomain/); assert.match(page, /force-dynamic/);
  assert.match(pdf, /request\.headers\.get\("host"\)/); assert.match(pdf, /lookupTenant\(host\)/);
  assert.doesNotMatch(page + pdf, /searchParams|authState|SESSION_COOKIE|getCurrentUser/);
  assert.match(ui, /result\.state === "valid"/); assert.match(ui, /detail\.pdf_available/); assert.match(ui, /target="_blank" rel="noopener noreferrer"/);
  assert.match(ui, /BrandLogo/); assert.match(css, /var\(--tenant-primary\)/); assert.match(css, /var\(--tenant-on-primary\)/);
  assert.match(config, /source: "\/certificates\/verify\/:path\*"/); assert.match(config, /noindex, nofollow, noarchive/);
});
