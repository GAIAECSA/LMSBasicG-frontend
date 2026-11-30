# Athena — verificación pública visual de certificados AUTOMATIC

Base frontend: `LMSBasicG-frontend-main.zip` del 26/11/2026. Contrato comprobado
contra `Athena_Backend_Patch_Verificacion_Publica_Certificados.zip`, no contra
el JSON histórico. Alcance: página pública de consulta por QR, PDF vigente y
branding del tenant. No se modifican módulos académicos, sesión, políticas,
certificados externos, campus, almacenamiento, infraestructura ni dependencias.

## Archivos completos

| Acción | Ruta |
| --- | --- |
| Agregar | `app/certificates/verify/[code]/page.tsx` |
| Agregar | `app/certificates/verify/[code]/pdf/route.ts` |
| Agregar | `components/public/certificate-verification.tsx` |
| Agregar | `components/public/certificate-verification.module.css` |
| Agregar | `lib/certificates/verification.ts` |
| Agregar | `tests/public-certificate-verification.test.mjs` |
| Agregar | `docs/CERTIFICADOS_VERIFICACION_PUBLICA_20261130.md` |
| Reemplazar | `next.config.ts` (únicamente añade cabeceras a la ruta pública) |
| Reemplazar | `docs/DISENO_Y_BRANDING.md` (conserva contenido y añade sección) |

Extraer el ZIP sobre la raíz del frontend, donde están `app/`, `components/`,
`package.json`, `next.config.ts` y `compose.yaml`. Revisar `git status` y
`git diff`. No hay cambios a package.json, lockfile, variables de entorno o
base de datos. Aplicar también el parche backend coordinadamente.

## Contrato y rutas

- Navegación pública: `/certificates/verify/{code}`. Next.js App Router SSR,
  fuera de `/campus`. `resolveTenant()` reutiliza el dominio real recibido
  en `Host`, no acepta `domain` de query string ni de cookies. El layout raíz
  conserva la resolución institucional y sus tokens visuales.
- Información: SSR llama a `BACKEND_INTERNAL_URL/api/v1/certificates/verify/{code}/details?domain={tenant.tenantDomain}`.
  No se usa el endpoint JSON histórico ni se envían cookies, JWT ni credenciales.
- PDF: botón abre `/certificates/verify/{code}/pdf` en otra pestaña; el Route
  Handler resuelve el tenant por `Host` y solicita al backend `/api/v1/certificates/verify/{code}/pdf?domain=...`.
  No expone URLs privadas ni credenciales de S3. No consulta ni cambia estado
  académico; FastAPI revalida cada acceso, incluidas las solicitudes Range.
- QR anteriores: la redirección 302 del parche backend dirige a esta misma
  página en navegación HTML. `Accept: application/json` y `*/*` conservan el
  JSON legacy; un escáner que haga solo preconsulta de API puede seguir viendo
  JSON hasta que abra la URL como navegador. El frontend no modifica esos endpoints.
- PDF 200/206: streaming inline, conserva `Accept-Ranges`, `Content-Range`,
  `Content-Length` si no codificado. 416 conserva `Content-Range`. Fallos
  controlados muestran HTML neutro en la pestaña PDF, no el JSON del upstream.
  404/403 se muestran como PDF no disponible; otros fallos como 503/502.
  Timeout de solicitud PDF: 120 s, también puede limitar una transferencia
  muy lenta. No se almacenan documentos en el frontend.

## Presentación

Tarjeta blanca centrada, encabezado institucional con bloque blanco para logo,
franja del color primario, filas separadas, iconos, botón principal. CSS Module
local, sin cambiar estilos globales. `BrandLogo` existente se reutiliza; si
no hay logo se usa su icono neutro, no un logo de otro negocio. En tarjeta se
usan superficies neutras y `--tenant-accent-ink` para contraste. Fondo del
campus `--tenant-background`, primario/hover y texto de botón de los tokens
calculados. Estados semánticos independientes (verde, rojo, ámbar, neutro).
Diseño adaptable con etiquetas accesibles, foco visible y textos largos que
se ajustan al ancho. No se añade navegación, sidebar, analítica ni login.

Solo para estado válido se muestran: nombres y apellidos, cédula completa
(string para conservar ceros), curso, horas, código y fecha de emisión.
Los nombres vienen del backend; las horas y cédula son datos actuales por
requisito aprobado. `issued_on` es fecha calendario ISO de Ecuador; se
formatea DD/MM/YYYY sin convertir a otra zona. Datos null muestran «No
disponible», nunca se inventan. No mostrar calificaciones ni otros datos.

| Respuesta details | Pantalla | PDF |
| --- | --- | --- |
| EMITIDO + is_valid true | Certificado válido | Solo si pdf_available true |
| REVOCADO | Certificado revocado | No |
| PENDIENTE | Certificado no emitido | No |
| EMITIDO + is_valid false | Certificado inválido | No |
| 404 o código malformado | Certificado no encontrado | No |
| Fallos de red, 5xx, JSON incorrecto o estado desconocido | Verificación no disponible | No |
| Válido, pdf_available false | Válido, aviso archivo no disponible | No |

No se muestran datos personales en estados no vigentes. La UI verifica el
contrato, pero no es autoridad para el acceso. Una renovación conserva el
código y presenta la fecha y PDF de última emisión que devuelva FastAPI. Los
fallos de resolución del tenant en el layout raíz mantienen el tratamiento
existente de dominio no encontrado/error global (no se altera dicho layout).

## Privacidad y caché

Los datos públicos por código son una decisión explícita de producto. La ruta
se renderiza dinámicamente, fetch no-store, sin prefetch del enlace PDF y
sin persistir en localStorage. `next.config.ts` añade solo a esta familia de
rutas Cache-Control private/no-store, X-Robots-Tag noindex/nofollow/noarchive,
Referrer-Policy no-referrer y nosniff. Metadata y enlace PDF complementan las
cabeceras. El backend mantiene su propia protección. Verificar cabeceras
finales en el proxy productivo: Nginx puede añadir otra Referrer-Policy.
No modificar Nginx aquí. Rate limiting y revisión de logs (el código es una
capacidad pública de acceso a datos personales) quedan a nivel de despliegue.
Una copia descargada o pantalla abierta no puede retirarse retroactivamente;
la siguiente petición PDF verifica vigencia. No se garantiza el noindex de
copias que terceros publiquen.

## Pruebas

`npm test` — suite Node con los casos anteriores más 13 pruebas nuevas de
contrato, fechas, estados, no-store, aislamiento por Host en wiring, streaming,
Range y revocación/renovación simuladas. No son pruebas E2E en navegador.
`npm ci` (si faltan dependencias), `npm run typecheck`, `npm run build` para
validar compilación Next.js completa. En este entorno se verificó el helper
TypeScript con tsc y se ejecutó npm test; faltan dependencias npm y no se pudo
completar su instalación, por lo que build y typecheck global quedan pendientes.

Aplicar localmente ambos parches y reconstruir con `docker compose up -d --build`.
Usar certificados ficticios de prueba. En navegador comprobar QR anterior y
nuevo, URL pública sin login, estados y renovación, PDF en otra pestaña y
acceso directo tras revocación; repetir desde dos dominios y en móvil. Validar
cabeceras y Range en el proxy real, y errores de storage. Verificar también
que la navegación privada y descargas de ADMIN/STUDENT continúan funcionando.
La suite backend ya se entregó en el parche previo; este parche no la cambia.
