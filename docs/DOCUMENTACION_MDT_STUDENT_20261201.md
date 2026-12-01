# Athena — Documentación MDT en el aula STUDENT (01/12/2026)

## Base y aplicación

Parche incremental preparado sobre `LMSBasicG-frontend-main (1).zip` con el
parche `Athena_Frontend_Parche_Matriculas_Quiz_Password_20261201.zip` aplicado.
Descomprimir en la raíz del repositorio frontend y reemplazar los archivos
existentes. No incluye archivos de los cambios anteriores salvo la documentación
acumulada de diseño. No requiere dependencias nuevas ni cambios en FastAPI,
PostgreSQL, Alembic, variables de entorno, Nginx o S3.

```powershell
npm test
docker compose up -d --build frontend
docker compose ps
docker compose logs --tail=100 frontend
```

## Navegación y reglas

- STUDENT con matrícula aceptada en curso MDT: Resumen / Documentación MDT /
  Contenido / Calificaciones / Certificado MDT. Ruta nueva:
  `/campus/courses/{courseId}/documents`.
- MOOC conserva sus cuatro secciones. Acceso directo a `documents` en MOOC
  recibe notFound. ADMIN y TEACHER conservan su menú y validación de workspace.
- Los formularios se montan únicamente en Documentación MDT. Contenido conserva
  el índice, recursos, acciones y progreso existentes. Resumen y Certificado
  enlazan a la nueva pestaña, esta última cuando existen documentos pendientes.
- `overview.documents` contiene los requisitos activos configurados y el estado
  real `submitted`. No asumir cuatro requisitos fijos ni excluir documentos que
  todavía no están disponibles. Si no hay documentos configurados se muestra
  un estado vacío y no se abre el aviso. No se inventa un estado documental si
  la consulta inicial del overview falla.
- El aviso usa un diálogo nativo con foco/modalidad del navegador, X accesible,
  cierre por Escape y un único CTA a Documentación MDT. No se cierra por tiempo.
  El estado de cierre es local al montaje en Contenido. Las actualizaciones de
  progreso no lo reinician. La clave del aula incluye usuario, curso y sección;
  la navegación a otra sección desmonta el recordatorio. La recarga consulta
  el overview de nuevo. No guardar preferencias en localStorage ni cookies.
- Tras una subida/reemplazo exitoso se usa el `onSaved` existente para recargar
  el overview, no se marca un documento como entregado de forma optimista.
  POST/PUT, PDF hasta 25 MiB, fecha de disponibilidad y autorización se conservan.
- La barra de documentos solo presenta cantidad y porcentaje de requisitos
  documentales. No recalcula ni altera `overview.progress` o `final_grade`;
  la elegibilidad y la emisión de certificados siguen siendo de FastAPI.

## Archivos

Modificados:
- `app/campus/courses/[id]/[section]/page.tsx`
- `components/campus/student-course.tsx`
- `components/campus/student-course-content.tsx`
- `components/campus/student-course-activities.tsx`
- `components/campus/student-course-certificate.tsx`
- `components/campus/student-course.module.css`
- `lib/student-course/domain.ts`
- `docs/DISENO_Y_BRANDING.md`
- `tests/student-classroom-20261123.test.mjs`

Nuevos:
- `components/campus/student-mdt-documents-reminder.tsx`
- `lib/student-course/mdt-documents.ts`
- `tests/student-mdt-documents.test.mjs`
- `docs/DOCUMENTACION_MDT_STUDENT_20261201.md`

## Pruebas de aceptación (navegador conectado al backend)

1. Curso MDT con 0/4: aparece Documentación MDT entre Resumen y Contenido.
2. Entrar a Contenido: aviso ámbar, 0/4, botón único de navegación y X.
3. Cerrar aviso con X o Escape; cambiar de recurso y realizar una actividad.
   El aviso no vuelve a salir durante esa entrada; lecciones siguen accesibles.
4. Ir a Resumen y volver a Contenido: aparece nuevamente. Repetir con recarga
   y con Atrás/Adelante del navegador.
5. CTA del aviso, enlace de Resumen y enlace de Certificado abren la pestaña.
6. Subir un PDF: verificar contador 1/4. Volver a Contenido: aviso de 3 pendientes.
7. Subir los restantes, comprobar 4/4, entrar a Contenido: no hay aviso.
8. Reemplazar un PDF y comprobar que se mantienen el conteo y las validaciones.
9. Curso sin documentos configurados: estado vacío, ningún recordatorio.
10. MOOC: no hay pestaña ni recordatorio; URL directa documental no autorizada.
11. ADMIN/TEACHER conservan sus vistas y gestión de documentos existente.
12. Verificar branding de al menos dos tenants, incluidos primarios rojos;
    aviso siempre ámbar, responsive móvil, foco y lectura mediante teclado.
13. Probar un error inicial de overview: no inventar el estado de los documentos.

La suite `npm test` incluye pruebas puras de proyección documental y condición
 del aviso, más comprobaciones de integración estructural. No sustituye las
 pruebas E2E de navegación, foco, carga de archivos y renderizado responsive.
