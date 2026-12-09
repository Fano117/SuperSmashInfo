# 02 — Catálogo de Requisitos, Trazabilidad y Backlog

Este documento complementa el SRS (`01-SRS.md`) con:
1. Catálogo consolidado de **requisitos funcionales / no funcionales / reglas de negocio**.
2. **Matriz de trazabilidad** requisito ↔ código ↔ endpoint.
3. **Backlog priorizado** de cambios recomendados para evolucionar la aplicación.

---

## 1. Catálogo consolidado de requisitos

### 1.1 Requisitos funcionales (RF)

| ID | Nombre | Prioridad | Estado actual |
|----|--------|-----------|----------------|
| RF-USU-01 | Listar jugadores | Alta | ✅ |
| RF-USU-02 | Crear jugador | Alta | ✅ |
| RF-USU-03 | Editar perfil (avatar/foto) | Media | ✅ |
| RF-USU-04 | Eliminar jugador (borrado lógico, con guardas) | Media | ✅ 2026-12-02 |
| RF-USU-05 | Ajustar puntos (delta) | Media | ✅ |
| RF-USU-06 | Historial de jugador (10) | Media | ✅ |
| RF-USU-07 | Eliminar foto | Baja | ✅ |
| RF-CON-01 | Capturar puntos por jugador | Alta | ✅ |
| RF-CON-02 | Semana automática (lunes a domingo) | Alta | ✅ 2026-12-04 (por fecha, desde el primer lunes de enero) |
| RF-CON-03 | Guardar conteo por lote | Alta | ✅ |
| RF-CON-04 | Autorización al guardar | Alta | ✅ (validada en servidor) |
| RF-CON-05 | Un conteo por semana | Alta | ✅ 2026-12-04 — bloqueo en cliente + `409` en servidor |
| RF-CON-06 | Historial 2 semanas | Media | ✅ 2026-12-02 (H-04 resuelto) |
| RF-CON-07 | Historial completo | Media | ✅ |
| RF-CON-08 | Editar registro con auditoría | Alta | ✅ |
| RF-CON-09 | Registro individual | Baja | ✅ |
| RF-CON-10 | Ganadores anuales (estático) | Baja | ✅ (hardcoded) |
| RF-TAB-01 | Ranking global | Alta | ✅ |
| RF-TAB-02 | Resumen por usuario | Media | ✅ |
| RF-TAB-03 | Exportar Excel | Media | ✅ |
| RF-BAN-01 | Consultar banco | Alta | ✅ |
| RF-BAN-02 | Pago de ahorro | Alta | ✅ |
| RF-BAN-03 | Pago de deuda | Alta | ✅ |
| RF-BAN-04 | Registrar gasto | Alta | ✅ |
| RF-BAN-05 | Historial de transacciones | Media | ✅ |
| RF-BAN-06 | Deudas por jugador | Media | ✅ |
| RF-BAN-07 | Autorización monetaria | Alta | ✅ (validada en servidor) |
| RF-APU-01 | Crear apuesta (2+ jugadores, saldo validado) | Media | ✅ 2026-12-02 |
| RF-APU-02 | Resolver apuesta (atómica, sin duplicados) | Media | ✅ 2026-12-02 |
| RF-APU-03 | Cancelar apuesta (solo pendiente) | Baja | ✅ 2026-12-02 |
| RF-APU-04 | Historial de apuestas + movimientos semanales | Baja | ✅ 2026-12-02 |
| RF-APU-05 | Ruleta de selección | Media | ✅ |
| RF-APU-06 | Autorización de apuesta | Media | ✅ (validada en servidor) |
| RF-HSC-01 | Jugar minijuegos | Baja | ✅ |
| RF-HSC-02 | Highscore global | Baja | ✅ |
| RF-HSC-03 | Guardar highscore | Baja | ✅ (selector de jugador en Arcade) |
| RF-HSC-04 | Top 10 | Baja | ✅ |
| RF-HSC-05 | Highscore por usuario | Baja | ✅ |
| RF-HSC-06 | Resumen de récords | Baja | ✅ |
| RF-RIF-01 | Lista de cosas | Baja | ✅ (local) |
| RF-RIF-02 | Girar y asignar | Baja | ✅ (local) |
| RF-RIF-03 | Guardar rifa | Baja | ✅ |
| RF-RIF-04 | Ver última rifa | Baja | ✅ |
| RF-RIF-05 | Historial de rifas | Baja | ✅ |
| RF-RIF-06 | Eliminar rifa | Baja | ✅ |
| RF-RIF-07 | Reiniciar/limpiar | Baja | ✅ |
| RF-RIF-08 | Intercambiar cosas entre jugadores | Baja | ✅ (local, 2026-12-08) |
| RF-SIS-01 | Health check | Media | ✅ |
| RF-SIS-02 | Despertar servidor | Media | ✅ |
| RF-SIS-03 | Servir avatares | Media | ✅ |
| RF-SIS-04 | Tema 8-bit | Baja | ✅ |
| RF-SIS-05 | Easter eggs | Baja | ✅ |
| RF-SIS-06 | Ruleta offline de carga | Baja | ✅ |

### 1.2 Requisitos no funcionales (RNF)

| ID | Categoría | Enunciado | Verificación |
|----|-----------|-----------|--------------|
| RNF-01 | Rendimiento | Carga < 2 s con servidor despierto. | Prueba manual / Lighthouse web. |
| RNF-02 | Seguridad | Todas las mutaciones exigen auth. | **Cumple** (2026-12-01): contraseña en servidor + token firmado en cada `POST/PUT/DELETE` (H-01 y H-02 resueltos). |
| RNF-03 | Seguridad | Upload limitado a imágenes ≤ 5 MB. | `multer` fileFilter/limits. |
| RNF-04 | Integridad | Deuda nunca negativa tras abono; las apuestas no dejan saldos negativos. | Cláusula `$set:0` en pago; guarda `$gte` + rollback en apuestas. |
| RNF-05 | Trazabilidad | Editar registro deja auditoría. | `historialModificaciones`. |
| RNF-06 | Usabilidad | UI retro coherente, español, alerts. | Revisión visual. |
| RNF-07 | Compatibilidad | Android/iOS/Web. | Expo managed + `react-native-web`. |
| RNF-08 | Mantenibilidad | Frontend TS, backend JS. | `tsconfig.json`, `package.json`. |
| RNF-09 | Disponibilidad | Tolerar cold-start. | `ServerWakeContext`. |
| RNF-10 | Portabilidad | Config por env. | `.env`, `EXPO_PUBLIC_API_URL`. |
| RNF-11 | Escalabilidad | Un grupo/banco; sin paginación. | Limitación conocida. |
| RNF-12 | Localización | Fechas `es-MX`, nombres en mayúsculas. | Uso de `toLocaleDateString`. |

### 1.3 Reglas de negocio (RN)

| ID | Regla |
|----|-------|
| RN-01 | `total = dojos − pendejos − mimidos − castitontos`; `chescos` neutral. |
| RN-02 | Un jugador no puede registrar `dojos > 0` dos veces en la misma semana. La semana va de **lunes a domingo y se cuenta desde el primer lunes de enero** (semana 1 = primer lunes → su domingo; los días previos pertenecen a la última semana del año anterior), calculada por la fecha en backend (`semanaService.js`) y cliente (`mobile/utils/semana.ts`). Se valida en cliente y servidor (`409`). |
| RN-03 | Semana en formato `AAAA-Snn` (lunes a domingo desde el primer lunes de enero). |
| RN-04 | Apuesta (2, 3, 4 o más jugadores): todos apuestan `cantidad`; el elegido recibe `cantidad × (n − 1)` y cada uno de los demás pierde `cantidad` del mismo punto (ej. 4 × 0.5 → +1.5 y 3 × −0.5). Con `dojos` el elegido es el ganador; con `pendejos`, `mimidos`, `castitontos` o `chescos`, el perdedor. Solo con puntos existentes (nadie queda en negativo), sin duplicados y con suma de movimientos igual a 0. |
| RN-05 | Pago de deuda: `banco += monto`, `deuda = max(0, deuda − monto)`. Si el abono supera la deuda, el excedente queda en el banco como **ahorro** (decidido 2026-12-05). |
| RN-06 | Gasto: `banco -= monto` (si hay saldo); `deuda += monto` **solo si `prestamo`** ("Préstamo Smash", por defecto en la API `true`); se divide entre seleccionados. |
| RN-07 | Highscore solo sube si es mayor. |
| RN-08 | Cosa rifada queda no disponible hasta reiniciar. |
| RN-09 | Conteo por lote solo envía valores ≠ 0. |
| RN-10 | Editar registro ajusta totales por la diferencia. |
| RN-11 | Los puntos de un jugador solo cambian con `$inc` atómico (conteo, edición por diferencia, apuestas, `/puntos`) y con valores numéricos validados; nunca se sobrescriben con un valor absoluto del cliente. |

---

## 2. Matriz de trazabilidad (requisito → código → endpoint)

| Requisito | Modelo | Ruta backend | Cliente móvil |
|-----------|--------|--------------|---------------|
| RF-USU-01..07 | `Usuario`, `RegistroSemanal` | `backend/src/routes/usuarios.js` | `mobile/services/api.ts` (USUARIOS), `conteo.tsx` |
| RF-CON-01..10 | `RegistroSemanal`, `Usuario` | `backend/src/routes/conteoSemanal.js`, `backend/src/services/semanaService.js` | `app/(tabs)/conteo.tsx`, `components/FormularioPuntos.tsx` |
| RF-TAB-01..03 | `Usuario`, `RegistroSemanal` | `backend/src/routes/tablaGlobal.js` | `app/(tabs)/tabla.tsx` |
| RF-BAN-01..07 | `Banco`, `Transaccion`, `Usuario` | `backend/src/routes/banco.js` | `app/(tabs)/banco.tsx`, `components/PasswordModal.tsx` |
| RF-APU-01..06 | `Apuesta`, `Usuario` | `backend/src/routes/apuestas.js` | `app/(tabs)/minijuego.tsx`, `components/Ruleta.tsx` |
| RF-HSC-01..06 | `Highscore` | `backend/src/routes/highscores.js` | `packages/components/games/*`, `services/api.ts` |
| RF-RIF-01..07 | `DojoRifa` | `backend/src/routes/dojoRifa.js` | `app/(tabs)/dojo.tsx` |
| RF-SIS-01..06 | - | `backend/src/index.js` | `_layout.tsx`, `context/ServerWakeContext.tsx`, `components/RuletaCarga.tsx` |

Rutas montadas en `backend/src/routes/index.js` bajo `/api`.

---

## 3. Backlog priorizado de cambios

> Prioridad: **P0** = bloqueante/seguridad, **P1** = correctitud, **P2** = mejora, **P3** = nice-to-have.
> Cada ítem incluye criterio de aceptación y archivos afectados.

### 3.1 P0 — Seguridad y datos críticos

| ID | Tarea | Criterio de aceptación | Archivos |
|----|-------|------------------------|----------|
| B-01 | ~~**Mover autenticación al backend.**~~ **Hecho (2026-12-01):** `POST /api/auth/login` valida `APP_PASSWORD`, emite token HMAC firmado (12 h) y las mutaciones sensibles exigen `Authorization: Bearer`. La contraseña ya no está en el bundle. | Sin token válido, `POST/PUT` sensibles responden 401. La contraseña no aparece en el código cliente. | `backend/src/routes/auth.js`, `backend/src/middleware/requireAuth.js`, `mobile/components/PasswordModal.tsx`, `mobile/services/api.ts` |
| B-02 | ~~**Validar propiedad/roles** en operaciones sensibles (pagos, gastos, edición histórica, apuestas).~~ **Hecho (2026-12-01):** todas las mutaciones exigen token; en la app los flujos sensibles piden la contraseña una sola vez por sesión (`useAuthGate`). | Sin token, `POST/PUT/DELETE` responden 401. Solo `GET` es público. | `backend/src/middleware/requireAuth.js`, `mobile/hooks/useAuthGate.ts` |
| B-03 | ~~**Corregir filtro de semanas (H-04).**~~ **Hecho (2026-12-02):** `semanaService.js` calcula las etiquetas `AAAA-Snn` de esta semana y la anterior; `GET /conteo-semanal/ultimas-dos-semanas` y `GET /tabla-global/resumen` filtran por ellas (con fallback por fecha para datos antiguos). `POST /conteo-semanal[/batch]` valida el formato (H-11). | `ultimas-dos-semanas` devuelve los registros reales de las 2 últimas semanas (verificado: antes 0, ahora 4). | `backend/src/services/semanaService.js`, `conteoSemanal.js`, `tablaGlobal.js` |
| B-04 | ~~**Validar saldo en apuestas.**~~ **Hecho (2026-12-02):** creación y resolución exigen saldo suficiente; la resolución usa `$inc` con guarda `$gte`, reclamo atómico (409 si ya está resuelta) y rollback si falla un débito. | No se puede apostar sin puntos; doble resolución no duplica; errores devuelven 400/409. | `backend/src/routes/apuestas.js`, `models/Apuesta.js` |
| B-05 | ~~**Cascada/soft-delete al eliminar usuario.**~~ **Hecho (2026-12-02):** borrado lógico (`activo: false`); los listados excluyen eliminados, el historial conserva la referencia y se bloquea si hay deuda o apuestas pendientes. Reutilizar el nombre reactiva al jugador con puntos a cero. | Borrar usuario no deja referencias colgantes. | `backend/src/routes/usuarios.js`, `models/Usuario.js` |
| B-06 | ~~**Persistir fotos fuera del disco efímero.**~~ **Hecho (2026-12-02):** se guardan como binario en MongoDB (`fotoData`/`fotoMime`, `select: false`) y se sirven por `GET /api/usuarios/:id/foto`; las fotos antiguas en `/uploads` se siguen sirviendo mientras existan. | Las fotos sobreviven redespliegues. | `backend/src/routes/usuarios.js`, `models/Usuario.js`, `mobile/services/api.ts`, `components/Avatar8Bit.tsx` |

### 3.2 P1 — Correctitud

| ID | Tarea | Criterio de aceptación | Archivos |
|----|-------|------------------------|----------|
| B-07 | ~~**Arreglar guardado de highscores (H-05).**~~ **Hecho (2026-12-01):** selector de jugador en Arcade que asigna `jugadorActivo`. | Jugar con un jugador guarda su récord en servidor. | `app/(tabs)/minijuego.tsx`, `components/games/*` |
| B-08 | ~~**Operaciones atómicas**~~ **Hecho (2026-12-05):** conteo, edición, banco y `/puntos` también son atómicos con compensación (ver `04` H-06). Antes: con `$inc`/transacciones en puntos, banco y resoluciones. **Parcial (2026-12-02):** apuestas resueltas con `$inc` + guarda de saldo; quedan `conteoSemanal.js` y `banco.js`. | Sin pérdidas por concurrencia. | `conteoSemanal.js`, `banco.js`, `apuestas.js` |
| B-09 | ~~**Unificar cálculo de `total`.**~~ **Hecho (2026-12-02):** `tabla.tsx` usa el virtual `usuario.total` del backend (y ordena por él); ya no recalcula. La exportación abre el XLSX real del backend en el navegador. | El cliente no recalcula; usa `usuario.total`. | `mobile/app/(tabs)/tabla.tsx`, `mobile/services/api.ts` |
| B-10 | **Validación de entrada** con `express-validator` (dependencia ya instalada pero sin uso). | Payloads inválidos → 422 con detalle. | `backend/src/routes/*` |
| B-11 | **Manejo centralizado de errores coherente.** Hoy las rutas capturan y responden; el `errorHandler` global casi no se usa. | Errores homogéneos `{ success, message }`. | `errorHandler.js`, rutas |
| B-12 | ~~**Validar `avatar` contra catálogo** en backend.~~ **Hecho** (verificado 2026-12-05, T-USU-12). | Avatar inválido → 400. | `models/Usuario.js` |
| B-13 | ~~**Semana correcta**~~ **Hecho (2026-12-04):** la semana pasa a **lunes a domingo contada desde el primer lunes de enero**, calculada por la fecha en `semanaService.js` y `mobile/utils/semana.ts`. Sustituye la regla de bloques de 7 días desde el 1 de enero, que hacía coincidir dos sesiones seguidas en la misma etiqueta. Las etiquetas históricas no se migran. | Dos sesiones semanales consecutivas siempre caen en semanas distintas. | `backend/src/services/semanaService.js`, `mobile/utils/semana.ts` |

### 3.3 P2 — Mejoras funcionales

| ID | Tarea | Beneficio | Archivos |
|----|-------|-----------|----------|
| B-14 | Paginación en historiales (registros, transacciones, rifas). | Escala con el uso. | rutas + cliente |
| B-15 | Edición de apuestas pendientes (cambiar participantes/cantidad). | Flexibilidad. | `apuestas.js`, `minijuego.tsx` |
| B-16 | Exportar también a PDF/CSV y filtrar por rango de fechas. | Reportes. | `tablaGlobal.js` |
| B-17 | Notificación/Toast en vez de `Alert` para feedback no bloqueante. | UX. | componentes UI |
| B-18 | Persistir lista de "cosas" de la rifa en backend (hoy solo `AsyncStorage`). | Multidispositivo. | `dojoRifa.js`, `dojo.tsx` |
| B-19 | Historial de la rifa por jugador (hoy solo texto `jugador`). | Analítica. | `models/DojoRifa.js` |
| B-20 | Panel de administración web. | Gestión cómoda. | nuevo frontend |

### 3.4 P3 — Calidad y operación

| ID | Tarea | Beneficio |
|----|-------|-----------|
| B-21 | ~~Tests unitarios de lógica de negocio.~~ **Hecho (2026-12-05)** con `node:test` en lugar de Jest (`backend/test/`, `npm test`). | Evita regresiones. |
| B-22 | ~~Tests de integración de endpoints.~~ **Hecho (2026-12-05):** `fetch` contra la app real + `mongod` temporal aislado (90 pruebas; ver `07-PLAN-PRUEBAS.md`). | Confianza en API. |
| B-23 | CI/CD (GitHub Actions: lint + tests + build). | Calidad continua. |
| B-24 | Docker Compose (Mongo + API) y variables de entorno documentadas. | Reproducibilidad. |
| B-25 | Migrar backend a TypeScript y compartir tipos con `mobile/types`. | Menos desalineación. |
| B-26 | Rate limiting y `helmet` en Express. | Endurecimiento. |
| B-27 | Logs estructurados (pino/winston). | Observabilidad. |
| B-28 | Documentar contrato con OpenAPI/Swagger. | Integración. |

---

## 4. Definición de "Hecho" (DoD) sugerida

Un cambio se considera terminado cuando:
1. Cumple el criterio de aceptación del requisito/backlog.
2. No rompe los contratos de API documentados en `05-API.md`.
3. Actualiza `docs/` si cambia el modelo de datos, endpoints o reglas.
4. Pasa lint (`npm run lint` en `mobile`) y, cuando existan, tests.
5. Se valida manualmente en al menos un dispositivo/emulador y en web (si aplica).

---

_Fin del documento 02._
