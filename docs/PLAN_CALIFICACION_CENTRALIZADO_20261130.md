# Athena — Plan de calificación centralizado (frontend)

Fecha: 30/11/2026. Base: LMSBasicG-frontend-main.zip + Athena_Frontend_Patch_Verificacion_Publica_Certificados.zip. Requiere Athena_Backend_Patch_Plan_Calificacion_Centralizado.zip (además del parche de certificados ya instalado). Este documento prevalece sobre las instrucciones históricas de edición del método en MODULO_CURSOS_FASE6.md, AULA_FASE9.md y MODULES_FRONTEND_V2_20261122.md.

## Reglas

- El único editor del método, inclusión y peso de Quiz/Homework es Módulos y lecciones → Plan de calificación (ADMIN y TEACHER autorizado). No se cambia el contrato de lectura de `grade_calculation_method`.
- Configuraciones generales solo realiza el PATCH multipart del curso, sin método; la creación mantiene AVERAGE por defecto en backend. No se alteran cursos existentes.
- Crear o editar propiedades de recursos no envía `counts_toward_grade` ni `grade_weight`. El backend inicializa nuevas actividades fuera del cálculo; editar contenido conserva la configuración. Se conserva la etiqueta informativa de inclusión.
- GET `/api/course-modules/{id}/grade-plan` consulta método activo, `active_items` y borrador. Los IDs de `active_items` son la fuente de verdad; la estructura actual se usa para títulos y para detectar lecturas cruzadas. Solo Quiz/Homework activos; no bloques raíz MDT.
- PUT `/api/course-modules/{id}/grade-plan/draft` guarda el borrador completo. Si hay actividades nuevas/archivadas desde que se guardó, reconciliar localmente por ID, preservar intersección, excluir nuevas, retirar archivadas y avisar. No se guarda automáticamente.
- POST `/api/course-modules/{id}/grade-plan/activate` recibe **`Content-Type: application/json` y cuerpo `{}`**. Sin ese cuerpo el cliente anterior no enviaba cabecera y el BFF devolvía 415. FastAPI utiliza el borrador persistido. No se relajan validaciones, permisos ni CSRF del BFF. Se conserva el BFF antiguo de método para compatibilidad de URL; el backend centralizado lo rechaza con 409, no se usa en la UI.
- AVERAGE oculta pesos y admite cero actividades incluidas, incluso un curso sin actividades. WEIGHTED exige al activar suma exacta 100% y al menos una incluida. Se permite guardar una distribución incompleta. Se usan unidades enteras de 0.0001% (Numeric(8,4) de PostgreSQL) para evitar falsos 100%. Pesos incluidos ponderados: 0.0001–100, máximo cuatro decimales. Los pesos válidos se conservan al cambiar a promedio o excluir; si un peso no aplicable es inválido (por ejemplo edición vacía antes de desmarcar, o dato histórico mayor a 100), se advierte y se sustituye únicamente al guardar por el valor interno 1, necesario para el contrato backend. No se normalizan pesos activos ponderados inválidos.
- El método vigente se distingue del borrador. La confirmación de activación exige curso, método, `activated: true` y recuento de matrículas válido; después se recargan plan y árbol. Si falla PUT/POST o se pierde la confirmación, se exige actualizar antes de reintentar; guardar borrador y activar son dos solicitudes separadas. No hay control de revisión/versionado concurrente entre ambas (limitación del contrato existente); evitar edición simultánea por dos operadores.
- Los cambios solo recalculan notas a través del servicio backend existente. No se tocan notas finales en frontend ni se generan/revocan certificados. El parche de verificación pública no se sobrescribe. Se reutilizan estilos locales y variables de branding, sin cambios globales.

## Aplicación

Copiar únicamente los archivos completos del ZIP sobre la raíz del frontend; no reemplazar carpetas enteras. Aplicar con el backend centralizado en la misma ventana de despliegue. Sin migraciones, cambios de entorno ni nuevas dependencias. Ejecutar `npm ci`, `npm test`, `npm run typecheck`, `npm run build` (con dependencias instaladas) o `docker compose up -d --build`.

## Validación

En la base con el parche de certificados: 203 pruebas Node aprobadas (190 anteriores y 13 nuevas), sin fallos ni omitidas. Se comprobó el envío real de `sendJson` con fetch simulado y el contrato de rutas, no un servidor Next.js real. Tipado estricto de `lib/course-modules/grade-plan.ts` y transpilación sintáctica de los cinco archivos TS/TSX del parche correctos. No fue posible instalar dependencias npm desde la caché (`ENOTCACHED`), por lo que no se ejecutó build, typecheck global ni E2E real. No afirmar validación de producción.

Pruebas manuales: ADMIN y TEACHER MOOC/MDT; crear Quiz y tarea (sin nota), editar recurso ya evaluable conservando configuración; guardar borrador WEIGHTED incompleto sin recalcular, activar 100%, cambiar a AVERAGE y activar sin error 415; excluir todas en AVERAGE; agregar/archivar recursos con borrador guardado; comprobar notas y certificados anteriores, y que usuarios STUDENT no tengan acceso. Revisar Network: POST activate con JSON `{}`, respuesta de FastAPI `activated: true`. Si hubo error de red, usar Actualizar plan antes de repetir la operación.
