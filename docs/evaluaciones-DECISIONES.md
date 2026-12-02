# Decisiones de la app Evaluaciones de Contratistas (histórico)

> Copia del `docs/DECISIONES.md` de la app Evaluaciones (`Activas/8`), que se unificó dentro de Contratación el 2026-12-02 y se
> retiró. Se conserva por el porqué de las reglas y lo **pendiente de confirmar con el negocio** (§9). En Contratación cambian: el
> proveedor es el **tercero**, el contrato es la **solicitud** completada (por su consecutivo), los frentes son los de Contratación
> y no se importan contratos ni proveedores. Lo vigente está en la sección "Evaluaciones de contratistas" de `CLAUDE.md`.

# Decisiones de diseño — Evaluaciones de Contratistas y Proveedores

Registro de las decisiones tomadas al construir la aplicación (diciembre de 2026), de dónde salió cada una y qué queda por confirmar
con el negocio. Fuente funcional: el prototipo `index.html` del repositorio `kmycortes/evaluacion-contratistas-proveedores` (un HTML con
`localStorage`, sin servidor) y las 44 historias del proyecto 13 de OpenProject.

## 1. Stack y estructura (igual que las apps nuevas de AED)

| Decisión | Por qué / de dónde |
|---|---|
| Express 4 + Sequelize 6 + PostgreSQL; React 18 + Vite 6 en **JavaScript plano** y **CSS Modules** (sin Tailwind) | Es el stack de Solicitudes, Cartera, HRMS, Bases y el Comercial nuevo. |
| Monorepo `backend/` + `frontend/`, un solo contenedor (Express sirve el build), todo el API bajo `/api` | Patrón de Solicitudes (Dockerfile de 3 etapas, `entrypoint.sh` con `npm start` = migrar + arrancar). |
| Manejo de errores de la familia (`ApiError`, `ApiResponse`, `asyncHandler`, `validate` con Zod, `errorHandler`, `notFoundHandler`) copiado tal cual | Contrato `{ success, data }` / `{ success:false, error:{ message, details } }` idéntico al resto. |
| Datos iniciales en **migraciones** idempotentes (no seeders) | Regla de Solicitudes: producción solo corre `db:migrate`. |
| Identidad visual: tokens, `AppShell` (riel con flyout, migas, engranaje), componentes `ui/` de Solicitudes/HRMS | Misma apariencia que las demás apps del portal. |
| Patrones de pantalla de la familia (revisión 2026-11-30): Configuración con `AccesosLayout` (menú lateral, de SIGER); listas con tarjeta de filtros aparte, `SortHeader`, `Tabs`, `EstadoVacio`/`FilasEsqueleto` y "Limpiar filtros" punteado (`Lista.module.css`/`Filtros.module.css` de SIGER y Cartera); detalles con `DetalleHero` (Cartera); portada con el encabezado de cifras de SIGER; `Badge` en mayúsculas como las seis apps | El usuario pidió que se vea igual que las demás apps. Se adaptaron las clases de `Pagina.module.css` (título, tabla, tarjetas, sin padding propio porque lo pone `.scrollArea`) en vez de reescribir cada página. |
| **Rediseño 2026-12-01** (estilo de la app Debti del usuario, mockups aprobados; reemplaza la fila anterior): neutros grises sin tinte de marca y un solo acento (azul AED), menú lateral plano con el logo arriba y la cuenta al pie, encabezado con buscador (Ctrl K), campana de avisos y "Nueva evaluación", franja de indicadores en las listas, puntaje con barra, cabecera blanca en los detalles y portada con el desempeño promedio como dato principal. Los avisos y los datos de la portada salen de `/inicio` (`avisos`, `porBanda`, `contratistas`) | Decisión del usuario tras comparar con los mockups. Se hizo cambiando `tokens.css`, `AppShell` y `Pagina.module.css`, así todas las pantallas toman el estilo sin reescribirlas. El formulario de evaluación conserva las tarjetas de criterio. |
| **Rediseño 2026-12-02: igual a los mockups** | Listas en una sola tarjeta (cifras arriba, segmentos y filtros en la cabecera, pie "Mostrando"), detalles con cabecera, cifras y dos columnas (lista y "Datos"), formulario con criterios en filas de botones, Tablero con periodo 3 meses / 12 meses / Todo, Importar en 3 pasos y Configuración con menú simple. Los nombres de las empresas se muestran como nombre propio (utils/formato.js#nombrePropio, solo al mostrar) y las fechas largas o relativas. Sin cifras tabulares en todo el texto: en Inter ensanchaban el guion de los códigos. | El usuario pidió parecido 100 % a los mockups aprobados y eligió el menú simple de Configuración. Se conservó toda la funcionalidad (filtros, orden, paginación, acciones); lo que el mockup no muestra quedó en "Más filtros", menús ⋯ o bloques plegables. |
| Gráficos con ApexCharts | Lo usa Solicitudes. |
| Pruebas con `node:test` (backend: cálculo, consolidación, importadores y API de punta a punta con una sesión del portal simulada; 27 pruebas) | Patrón de portal-auth (`auth/test`). |
| Puertos de desarrollo: backend **3071**, Vite **5221** | Libres frente a las demás apps (3021/5193 Solicitudes, 3060 portal-auth, 5178 portal). |

## 2. Acceso

| Decisión | Por qué |
|---|---|
| **Solo** la sesión del portal AED (`portal_session`, verificada con `utils/portalAuth.js`, copia idéntica del cliente de `0. PLATAFORMA AED/auth/cliente`). Sin login propio, sin MSAL, sin contraseñas. | App nueva: no hay usuarios ni login heredado que migrar; el plan del login global dice que las apps nuevas entran con el portal. Equivale a `PORTAL_AUTH=required` siempre. |
| Slug en el portal: `evaluaciones` (ruta `/evaluaciones/` detrás del gateway). Migración `auth/src/db/migrations/20261201000000-app-evaluaciones.js` en el repo de la plataforma. | Convención: el slug es la ruta en el gateway. |
| Usuarios locales con **un rol** cada uno; el rol se relee de la base en cada petición. Si el portal da acceso pero no hay usuario local: 403 "pide a un administrador que te cree" (no se crean solos). | Mismo comportamiento que las apps migradas (plan del login global §3.5). |
| `ADMIN_EMAILS`: los correos listados se crean solos como administradores la primera vez. | Arranque de una app vacía sin acceso a la base (como `PORTAL_ADMIN_EMAILS` del portal). |
| Roles editables con permisos por función (11 permisos). Roles iniciales: Administrador, Gestor de contratos, Evaluador, Consulta. | HU-45 "Gestionar permisos de acceso a funciones". Más simple que el modelo de Solicitudes (un rol por usuario, sin alcance por frente) porque el prototipo no tenía permisos. |

## 3. Modelo de datos (cambios frente al prototipo)

| Prototipo | Aplicación | Por qué |
|---|---|---|
| Una fila por contrato con **solo el último** puntaje EI/ES/EF; sin fecha de ES ni EF | **Una evaluación = un registro**, con fecha, respuestas por criterio, evaluador y su historial. El cuadro maestro se **calcula** agrupando. | Se perdía el historial (bug 4 del análisis); HU-21 pide historial por proveedor. |
| Frente guardado por **nombre** | Frente por **id/código de obra** (`frentes`, 202 del prototipo); el texto del archivo se conserva aparte. | Los nombres se repiten entre proyectos ("Urbanismo", "General") y mezclaban obras (bug 5). |
| NIT con puntos y guiones en unos lados y sin ellos en otros | NIT normalizado (sin puntos ni dígito de verificación) como llave del proveedor. | Filas duplicadas por NIT con distinto formato (bug 6). |
| Etapa "E3" en unos lados y "3" en otros | Siempre `E{n}`. | Grupos duplicados en el tablero (bug 14). |
| Criterios fijos en el código | `formato_versiones`: criterios versionados; cada evaluación guarda la versión con que se calificó. Guardar cambios crea una versión nueva y vigente; se puede volver a una anterior. | HU-38/39/40 ("versionar criterios"): cambiar un peso no debe alterar evaluaciones ya hechas. |
| `localStorage` | PostgreSQL. 4.226 proveedores, 56 especialidades, 202 frentes y 7 áreas del prototipo se siembran en una migración. | |

## 4. Cálculo del puntaje

- Escala de 500 en los tres formatos y la fórmula del prototipo: cada criterio aporta `(valor / máximo de su escala) × (peso / suma de pesos de los criterios respondidos) × 500`. Para EI (escala 0-5) da exactamente `Σ valor × peso%` del prototipo (hay prueba).
- **No aplica (N/A)** saca el criterio y reparte su peso en proporción entre los demás (regla del prototipo).
- Tres escalas: `cero_cinco` (EI; el **0 "No cumple" es una respuesta válida**; en el prototipo contaba como sin responder y no dejaba guardar, bug 3), `uno_cinco` (rúbrica, ES y criterios 3-4 de EF), `frecuencia` 1-4 (EF).
- El **backend recalcula siempre** al guardar; el frontend usa una copia de la misma función (`utils/puntaje.js`) solo para mostrar en vivo.
- Bandas del semáforo configurables (por defecto ≥400 muy confiable, ≥321 confiable, ≥251 aceptable con acciones, menos crítico). El "puntaje mínimo 251" se muestra pero no bloquea (igual que el prototipo).

## 5. Reglas de negocio

| Tema | Decisión |
|---|---|
| Borrador / finalizar | Un borrador se guarda incompleto y no cuenta en cuadro, tablero ni alertas. **Finalizar** valida: razón social, todos los criterios calificados o N/A (al menos uno aplicable) y, en ES/EF, estado en obra y frente (HU-15, HU-18). |
| Consecutivo | `TIPO-AÑO-NNNN` (del prototipo), pero el **año sale de la fecha de la evaluación** (el prototipo usaba la de abrir el formulario, bug 13) y se asigna **al finalizar** con un contador atómico en base (`INSERT … ON CONFLICT`); los borradores no gastan números. |
| Código de obra | Se valida `^[A-Z]E\d-\d{3}$` (p. ej. `BE1-001`) y se completa solo con el frente (HU-15; el prototipo no validaba). |
| Evaluador y fecha automáticos (pedido del usuario, 2026-11-30) | El evaluador es la persona en sesión que crea la evaluación y la fecha es el día en que se finaliza; el formulario no los pide ni la API los acepta. Una reabierta conserva su fecha. La cédula del evaluador se dejó de pedir (ni la app ni el portal la tienen); el documento la muestra solo si viene de una carga histórica. |
| Edición protegida (HU-23) | Una finalizada solo la corrige quien tiene "Editar evaluaciones finalizadas", y solo en campos no protegidos (observaciones, contacto, frente, especialidad, área, código de obra, estado en obra…). Empresa, contrato, fecha, evaluador y calificaciones están protegidos: hay que **reabrirla** (con motivo). Todo queda en el historial con antes/después. |
| Depuración (HU-24) | Una finalizada no se borra: se **anula** (permiso "Anular y eliminar registros", con motivo) y sale de cuadro, tablero y alertas. Se pueden eliminar del todo: borradores (quien lo creó o quien depura) y anuladas (quien depura). |
| Vigencia de la EI (HU-30) | La EI califica a la **compañía**: vale la última EI de la compañía (aunque sea de otro contrato), 365 días, aviso 60 días antes (configurables). |
| Alerta crítica (HU-29) | N evaluaciones **seguidas y más recientes** bajo el umbral (por defecto 2 bajo 300). Diferencia con el prototipo: él usaba la racha máxima histórica; aquí, si la última ya superó el umbral, la alerta se apaga. |
| Pendientes de EI (HU-30) | Contratos vigentes cuya compañía no tiene EI o la tiene vencida. |
| Tendencia | Promedio del último mes con evaluaciones frente al anterior; ±2 puntos (configurable). |
| Indicadores ISO | **Reales**: cada criterio tiene norma; se califica cada evaluación solo con los criterios de esa norma. El prototipo los inventaba con multiplicadores fijos (bug 11). |
| Calificación previa | Última evaluación finalizada de la misma compañía en el mismo frente (por código, no por nombre), con la variación. |
| Desde el listado de contratos se puede crear EI, ES o EF | El prototipo solo ofrecía ES/EF (bug 20). |

## 6. Importaciones (HU-32 a 37)

Todas en dos pasos: **previsualizar** (no escribe; muestra coincidencias con proveedores, frentes y especialidades, avisos y duplicados) y **aplicar** lo revisado (se pueden excluir filas y corregir frente/especialidad). Los archivos no se guardan.

| Importación | Decisión |
|---|---|
| Contratos (Excel) | Reglas de encabezados del prototipo. **Agrega y completa**: no reemplaza todo como el prototipo (bug 9) y una celda vacía no borra datos. Opción de crear los proveedores que no existan. Sugiere frente (puntaje del prototipo) y especialidad (palabras clave del prototipo). |
| Proveedores (Excel) | Upsert por NIT. |
| Informe mensual (Excel multipestaña) | Reglas del prototipo (OBRA/ETAPA, FECHA, fila CONTRATISTA, 6 criterios). Cambios: celda vacía = no aplica (el prototipo la contaba como 0). **Validación de la columna K (HU-36)**: el prototipo no la tenía; se toma la columna titulada TOTAL/PUNTAJE/CALIFICACIÓN después de los criterios o, sin título, la **K**; si viene en escala de 5 se lleva a 500; diferencia > 1 punto frente al recalculado = aviso. El puntaje guardado es el del informe (sus 6 pesos: 25/20/20/15/10/10) y las 6 notas se guardan sobre los criterios del formato ES (el criterio "Documentación del sistema de calidad" queda N/A). Detección de duplicados al reimportar. |
| PDF | Regex del prototipo (formato del sistema anterior) con pdf.js en el servidor; cada PDF se revisa y edita antes de agregarlo. Solo trae el total (sin respuestas por criterio). |
| Evaluaciones históricas (HU-33) | No existía en el prototipo: se importa la **base maestra** con las mismas columnas que exporta el cuadro. Cada fila crea hasta 3 evaluaciones; como la base no trae fecha de ES/EF, se pide una **fecha de corte**. No duplica al reimportar. |

## 7. Exportación

El Excel del cuadro maestro respeta las columnas y el orden de la base maestra de SharePoint del prototipo (incluidos `FRENTE ` con espacio final y `FECHA  E.I` con doble espacio) y agrega al final contrato, consecutivos y estado de vigencia de la EI.

## 8. Documento PDF

Vista imprimible (`/evaluaciones/:id/imprimir`) que se guarda como PDF desde el navegador, como hacía el prototipo (`window.print`), con logo, datos, tabla de criterios con pesos base y ajustados, total, banda, histórico en el frente y firmas (evaluador y visto bueno configurable). No se generó un PDF en el servidor para no sumar una dependencia más.

## 9. Pendiente de confirmar con el negocio

1. **Códigos reales del SGC** de los formatos (el prototipo traía `FT-XX3-XX` y `FT-XX4-XX`; ES sin código). Se cambian en Configuración → Formatos.
2. **Columna K**: confirmar que el total del informe mensual está en la K y en qué escala.
3. **Pesos del informe mensual** (25/20/20/15/10/10) frente al formulario ES (25/20/10/10/15/10/10): son distintos en el prototipo; se respetó cada uno.
4. **Umbral de la alerta crítica** (300) distinto del corte del semáforo (251): se dejó como en el prototipo y es configurable.
5. **HU-09**: no existe en OpenProject (la numeración salta de HU-08 a HU-10).
6. Fortalezas/oportunidades de la EF y área solicitante ahora sí se guardan (el prototipo no las guardaba).
