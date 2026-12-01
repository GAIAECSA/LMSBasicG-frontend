# Athena frontend — Matrículas, Quiz y contraseña administrativa (01/12/2026)

## Base y aplicación

Base: `LMSBasicG-frontend-main (1).zip` suministrado el 01/12/2026. Requiere el
backend `Athena_Backend_Parche_Quiz_Password_20261201.zip`, aplicado ANTES del
frontend. En un backend antiguo el campo `new_password` podría ignorarse; no
utilizar este frontend contra esa versión. No se modifican package.json,
package-lock.json, Nginx, Docker, variables de entorno, base de datos ni branding
config. Este ZIP contiene únicamente archivos completos para sustituir/agregar
con rutas relativas a la raíz del frontend. Hacer copia o commit antes de aplicar.

Desde la raíz del frontend con el `.env` habitual:

```powershell
docker compose up -d --build frontend
docker compose ps
docker compose logs --tail=100 frontend
```

Si el proxy existente conserva la IP previa del contenedor y devuelve 502, una
vez el frontend esté saludable, ejecutar `docker compose restart proxy`.
No ejecutar migraciones ni eliminar volúmenes.

## Matrículas

Vista principal `Matrículas` (lista y filtros originales), vista secundaria
`Matricular` con Usuarios existentes y Matrícula masiva / Excel. Se mantienen
URLs, payloads, validación, filtros, asignación y modificación de roles, estados,
límite de 300 filas, resultados de lote y transacciones existentes. La búsqueda
de usuarios se activa solamente al abrir Usuarios existentes; los borradores y
selecciones se conservan al cambiar de sección. El resultado por participante
queda visible en la sección de matrícula tras la operación; al cambiar método
se limpia el resultado como antes. No se cambian los roles ni estados.

## Quiz

- El BFF `lib/course-modules/paths.ts` permite exclusivamente GET para
  `quiz/blocks/{block_id}/edit-state`. El guard existente del curso verifica
  pertenencia del bloque, rol ADMIN/TEACHER, sesión y políticas. FastAPI conserva
  la autoridad final. Se valida estrictamente la respuesta de tres booleanos.
- Sin intentos: crear, editar, importar GIFT como antes. Edición PATCH a
  `/api/v1/quiz/questions/{id}` con `question`, `options`, `correct_answer` y
  `value` si la puntuación es MANUAL. No se envía el tipo ni el orden; se
  conserva el valor previo cuando está en modo AUTO. Se mantienen los tres
  tipos y el algoritmo existente. Se evita editar la clave en dos peticiones.
- Con intentos: solo se muestra `Corregir respuesta correcta`. El enunciado y
  opciones no son editables; el corrector permite seleccionar clave y exige
  motivo de cinco caracteres útiles. PATCH a `/api/v1/quiz/questions/{id}/correct-answer`
  con `correct_answer` y `reason`, previa confirmación. Auditoría y recálculo
  permanecen en backend. Booleano `false` se conserva como booleano.
- Estado desconocido: acciones del banco e importación deshabilitadas hasta
  recargar. Ante HTTP 409 se consulta banco y estado de nuevo, no se reintenta
  automáticamente. Un borrador de edición incompatible con el nuevo estado se
  descarta; los de creación/edición se conservan ante errores ordinarios. El
  corrector se cierra ante conflicto para volver a seleccionar con datos vigentes.
- El tipo original de una pregunta existente no se cambia (contrato backend).
  La eliminación de una opción durante edición no implica eliminar preguntas.
- Los modos de puntuación, configuración e importación GIFT mantienen las rutas
  anteriores. Sin reescritura de otros tipos de actividad ni de la calificación.

## Seguridad de usuarios

Sección opcional para destinatario VISITOR (incluye estudiantes y docentes por
matrícula), no para ADMIN ni la propia cuenta administrativa. `new_password`
solo se envía al activar el cambio y cuando coincide con la confirmación local.
8–128 caracteres Unicode, no solo espacios; la clave no se recorta. No se envía
confirmación ni se solicita contraseña anterior. Sin persistencia de claves en
localStorage/sessionStorage; se limpian los campos al desactivar, cerrar, cambiar
rol o guardar correctamente. Se permite mostrar/ocultar mientras se escribe.

El BFF conserva autorización, mismo origen y límite JSON. El backend comprueba
el rol real del destinatario y el tenant y revoca sus sesiones de forma atómica.
Se utilizan mensajes genéricos en errores upstream de reset, sin reflejar datos
sensibles. El rol no cambia por el reset. El usuario inicia sesión con la nueva
clave sin cambio obligatorio. La creación de usuarios conserva su flujo anterior.

## Pruebas ejecutadas

- `npm test`: 234/234 (221 existentes y 13 nuevas). Una prueba previa de usuarios
  ahora importa el contrato directamente, eliminando una ruta absoluta al
  TypeScript del entorno anterior. Las pruebas combinan funciones puras,
  petición fetch simulada y comprobaciones estructurales del código.
- TypeScript estricto de los cuatro módulos de contrato/cliente modificados:
  correcto. Transpilación sintáctica TS/TSX de los ocho archivos de código:
  correcta. No equivale a typecheck global ni a ejecución React en navegador.
- `npm ci` no pudo completar la instalación: cache sin dependencias y error de
  npm en el intento de acceso al registro. No se pudo ejecutar el typecheck
  completo, build de Next.js, pruebas E2E ni Docker en este entorno.

### Validación local antes de producción

Con Node 22 y dependencias instaladas: `npm ci`, `npm test`, `npm run typecheck`,
`npm run build`. Comprobar en un tenant de pruebas:

1. Abrir Matrículas: lista inicial, filtros y cambio de rol. Ir a Matricular,
   buscar un usuario existente, matricular, consultar resultado y volver a lista.
   Importar Excel de prueba y comprobar atomicidad, estados y reactivación.
2. Quiz sin intentos: crear y editar SINGLE, MULTIPLE y TRUE_FALSE; editar una
   opción correcta y su clave conjuntamente. Añadir/quitar opciones y comprobar
   estados de selección, teclado, móvil y tema no azul. Importar GIFT.
3. Iniciar un intento desde otra sesión; comprobar acciones de edición bloqueadas
   y corrector disponible. Simular editor abierto antes de iniciar intento y
   comprobar refresco por 409. Corregir clave y revisar notas e historial.
4. Editar VISITOR sin activar cambio: la clave anterior permanece. Activar
   cambio, probar confirmación diferente y valores inválidos, guardar con una
   clave válida. Comprobar sesión revocada, contraseña anterior rechazada y
   acceso normal con nueva clave. No debe aparecer para ADMIN. FastAPI debe
   denegar intentos directos con otro tenant o rol no autorizado.
5. Verificar que estudiantes/docentes siguen accediendo a las funciones normales,
   que encuestas/foros/tareas no sufren regresiones y que no hay claves en logs.

No se ha desplegado en la VPS ni probado con FastAPI/PostgreSQL reales desde el
navegador. No se incluye ningún secreto ni archivo de configuración productivo.
