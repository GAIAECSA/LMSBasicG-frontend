import type { Metadata } from "next";
import { resolveTenant } from "@/lib/tenant/resolve";
import { backendBaseUrl } from "@/lib/backend/config";
import { getVerification, type VerificationResult } from "@/lib/certificates/verification";
import { CertificateVerification } from "@/components/public/certificate-verification";

// Los datos personales y la vigencia nunca deben persistir en el Full Route Cache.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Verificación de certificados",
  description: "Consulta de vigencia de certificados de capacitación.",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
};

export default async function VerificationPage({ params }: { params: Promise<{ code: string }> }) {
  const tenant = await resolveTenant();
  const { code } = await params;
  let result: VerificationResult;
  try { result = await getVerification(backendBaseUrl(), tenant.tenantDomain, code); }
  catch { result = { state: "unavailable" }; }
  return <CertificateVerification tenant={tenant} result={result} />;
}
