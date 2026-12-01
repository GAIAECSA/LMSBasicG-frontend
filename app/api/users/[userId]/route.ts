import { NextRequest, NextResponse } from "next/server";
import { apiFetch } from "@/lib/auth/backend";
import { canAssignPlatformRoles } from "@/lib/users/permissions";
import { legacyUpdatePayload, parseUser, validUpdateUser } from "@/lib/users/types";
import { authorizeUserAdmin, limitedJson, upstreamUserError, userApiError, userIdFromPath, verifyMutationOrigin } from "@/lib/users/route-guard";

export const runtime = "nodejs";

type Context = { params: Promise<{ userId: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  const invalidOrigin = verifyMutationOrigin(request);
  if (invalidOrigin) return invalidOrigin;
  const userId = userIdFromPath((await params).userId);
  if (!userId) return userApiError(400, "Identificador inválido");
  const context = await authorizeUserAdmin(request);
  if ("response" in context) return context.response;
  const payload = await limitedJson(request);
  if ("response" in payload) return payload.response;
  if (!validUpdateUser(payload.value)) return userApiError(400, "Datos de edición inválidos");
  const input = payload.value;
  if (userId === context.currentUserId && input.is_active === false) {
    return userApiError(400, "No puedes desactivar tu propia cuenta");
  }
  if (input.new_password !== undefined && (userId === context.currentUserId || input.role_code === "ADMIN")) {
    return userApiError(403, "Solo puedes restablecer contraseñas de usuarios visitantes");
  }
  if (input.role_code !== undefined && !canAssignPlatformRoles()) {
    return userApiError(501, "El cambio de rol requiere una ampliación de FastAPI");
  }
  const body = canAssignPlatformRoles() ? input : legacyUpdatePayload(input);
  try {
    const response = await apiFetch(`/api/v1/users/${userId}`, context.token, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (!response.ok) {
      // No reflejar mensajes upstream al enviar credenciales, ni siquiera ante un backend antiguo.
      if (input.new_password !== undefined) {
        const status = [400, 401, 403, 404, 409, 422, 428, 429, 503].includes(response.status) ? response.status : 502;
        return userApiError(status, status === 403 ? "Solo se permite restablecer contraseñas de visitantes de tu institución" :
          status === 404 ? "Usuario no encontrado" : status === 422 || status === 400 ? "Revisa los datos y la nueva contraseña" :
          "No fue posible confirmar el cambio. Verifica el estado de la cuenta antes de reintentar");
      }
      return upstreamUserError(response);
    }
    const user = parseUser(await response.json(), context.tenantId);
    if (!user || user.id !== userId) return userApiError(502, "Respuesta inválida al actualizar el usuario");
    if (input.role_code && user.role.code !== input.role_code) {
      return userApiError(502, "FastAPI no aplicó el cambio de rol. Verifica la cuenta antes de reintentar");
    }
    return NextResponse.json({ user }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return userApiError(503, "No fue posible actualizar el usuario") }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const invalidOrigin = verifyMutationOrigin(request);
  if (invalidOrigin) return invalidOrigin;
  const userId = userIdFromPath((await params).userId);
  if (!userId) return userApiError(400, "Identificador inválido");
  const context = await authorizeUserAdmin(request);
  if ("response" in context) return context.response;
  if (userId === context.currentUserId) return userApiError(400, "No puedes eliminar tu propia cuenta");
  try {
    const response = await apiFetch(`/api/v1/users/${userId}`, context.token, { method: "DELETE" });
    if (!response.ok) return upstreamUserError(response);
    if (response.status !== 204) return userApiError(502, "Respuesta inválida al eliminar el usuario");
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  } catch { return userApiError(503, "No fue posible eliminar el usuario") }
}
