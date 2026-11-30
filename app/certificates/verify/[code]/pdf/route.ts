import type { NextRequest } from "next/server";
import { normalizeHostname } from "@/lib/tenant/hostname";
import { lookupTenant, TenantNotFoundError } from "@/lib/tenant/lookup";
import { backendBaseUrl } from "@/lib/backend/config";
import { getPublicPdf, pdfError, validCertificateCode } from "@/lib/certificates/verification";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const host = normalizeHostname(request.headers.get("host"));
  if (!host || !validCertificateCode(code)) return pdfError(404);
  try {
    // Igual que resolveTenant del layout: no confiar en domain de la URL ni cookies.
    const tenant = await lookupTenant(host);
    return await getPublicPdf(backendBaseUrl(), tenant.tenantDomain, code, request.headers.get("range"));
  } catch (error) {
    return pdfError(error instanceof TenantNotFoundError ? 404 : 503);
  }
}
