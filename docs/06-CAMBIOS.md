# 06 — Registro de cambios verificados

Bitácora de **todos los cambios** aplicados al proyecto. Cada entrada documenta **qué** cambió,
**por qué**, **dónde** y **cómo se verificó**, cumpliendo la regla obligatoria de `AGENTS.md`.

> Orden: **el más reciente primero**.

---

## 2026-12-08 — Ruleta de carga por toque, rifa con scroll e intercambio, "Préstamo Smash"

**Tipo:** funcionalidad + UX (app y backend)
**Motivo:** pedido del usuario: (1) la ruleta de carga giraba sola; (2) la última rifa guardada no se
podía desplazar y salía cortada; (3) hacen falta intercambios de cosas entre jugadores; (4) no todos
los gastos del banco deben convertirse en deuda.

| Archivo | Qué cambió |
|---|---|
| `mobile/components/RuletaCarga.tsx` | Nueva prop `toques`: la ruleta queda en espera hasta un toque nuevo (se quitó el temporizador `ESPERA_MS` que la hacía girar sola). Los toques durante un giro se ignoran. Texto "TOCA LA PANTALLA PARA GIRAR". |
| `mobile/components/ServerWakeScreen.tsx` | `Pressable` a pantalla completa que incrementa `toques`; el botón REINTENTAR sigue funcionando. |
| `mobile/app/(tabs)/dojo.tsx` | Modal "Última rifa guardada": la lista va en un `ScrollView` (`flexShrink: 1`) con CERRAR fijo abajo. Nuevo botón **🔄 CAMBIAR** en Resultados y modal de intercambio (jugador 1 + cosa, jugador 2 + cosa, GUARDAR); los resultados intercambiados reciben ids nuevos (la clave de idempotencia de la rifa cambia) y `intercambio: true` (marca 🔄). |
| `backend/src/models/Transaccion.js` | Campo opcional `prestamo: Boolean` (solo retiros). |
| `backend/src/routes/banco.js` | `POST /banco/gasto` acepta `prestamo`; solo con `true` suma deuda. Ausente ⇒ `true` (compatibilidad con la app ya instalada); valor inválido ⇒ 400. |
| `mobile/services/api.ts`, `mobile/types/index.ts` | `registrarGasto(..., prestamo)`; `Transaccion.tipo` incluye `pago_deuda` y `prestamo?`. |
| `mobile/app/(tabs)/banco.tsx` | Checklist **"Préstamo Smash"** en Gastos (desmarcado por defecto, se desmarca tras guardar). El historial etiqueta "Préstamo Smash" / "Gasto (sin deuda)" y ahora muestra los abonos de deuda (`pago_deuda`) como ingreso (+), antes salían en rojo como retiro. |
| `backend/test/banco.test.js`, `backend/test/helpers/invariants.js` | T-BAN-16 (gasto sin préstamo no toca la deuda) y T-BAN-17 (préstamo suma deuda; `prestamo` inválido → 400). La invariante I6 reproduce la deuda solo con retiros `prestamo !== false`. |
| `docs/01..05, 07`, `PRUEBAS.md` | RF-BAN-04, RN-06, CU-03, RF-RIF-04, RF-RIF-08 (nuevo), RF-SIS-06, modelo `transaccions`, contrato de `/banco/gasto`, PR-59…61/77 reescritas y PR-83…87 nuevas. |

### Verificación

```text
cd backend && npm test        → 92/92 ✅ (antes 90; +T-BAN-16, T-BAN-17)
cd mobile && npx tsc --noEmit → sin errores
npx eslint (archivos tocados) → 66 errores previos (React Compiler: refs/impure en render) antes y después; 0 nuevos
```

> **Pendiente en dispositivo (⬜ en `PRUEBAS.md`):** PR-59…61 y PR-77 (ruleta por toque), PR-83
> (scroll de la última rifa), PR-84/85 (intercambio), PR-86/87 (gasto con y sin préstamo). No se
> ejecutó la app en emulador en este cambio.

---

## 2026-12-08 — Documentación al estado actual y decisión de abono excedente

**Tipo:** documentación
**Motivo:** dejar la documentación alineada con el código tras la verificación del 2026-12-05.

| Archivo | Qué cambió |
|---|---|
| `docs/01-SRS.md`, `docs/02-REQUISITOS.md` | RN-05: un abono mayor que la deuda suma el monto completo al banco; el excedente es **ahorro** (decisión del usuario). |
| `docs/05-API.md`, `docs/07-PLAN-PRUEBAS.md`, `backend/test/banco.test.js` | T-BAN-03 pasa de "pendiente de decisión" a regla fijada. |
| `docs/04-INGENIERIA-INVERSA.md` | Árbol de archivos con `app.js`, `puntosService.js`, `respuestas.js` y `test/`; guía "cambiar la regla de puntos" actualizada. |
| `docs/README.md`, `README.md`, `AGENTS.md` | Índice con `07`, estado actual, `npm test` y rango de hallazgos `H-01…H-33`. |

### Verificación

```text
cd backend && npm test        → ver PRUEBAS.md A-16 (re-ejecutado el 2026-12-08)
cd mobile && npx tsc --noEmit → sin errores
Sin cambios de comportamiento: solo documentación y el título de T-BAN-03.
```

---

## 2026-12-05 — Verificación funcional completa y arreglo de la build de EAS

**Tipo:** pruebas + correcciones (backend, app) + build
**Motivo:** la build del APK fallaba en `minifyReleaseWithR8` y se pidió una verificación completa
de la app. Detalle de cada hallazgo, causa y riesgo residual: [`07-PLAN-PRUEBAS.md`](./07-PLAN-PRUEBAS.md) §6.

### Cambios

| # | Qué | Archivos | Prueba |
|---|---|---|---|
| 1 | **Build EAS:** se quita `expo-av` (sin uso; incompatible con SDK 58 → clases faltantes en R8). | `mobile/package.json`, `package-lock.json` | `expo-doctor` 20/20 |
| 2 | Suite de pruebas `npm test` (`node:test` + `mongod` temporal aislado, 90 pruebas, 10 invariantes). | `backend/test/**`, `backend/package.json` | — |
| 3 | La app Express se separa del arranque para poder probarla; se quita la IP LAN fija del log. | `backend/src/app.js` (nuevo), `src/index.js` | todas |
| 4 | Conteo: índice único parcial `conteo_dojos_unico_por_semana`, jugador repetido en lote → 400, conflicto → 409, compensación si falla a medias, valores 0…1000 y no todo ceros. | `routes/conteoSemanal.js`, `models/RegistroSemanal.js`, `services/puntosService.js` | T-CON-03…07, 17, 18 |
| 5 | Edición histórica con concurrencia optimista (409), sin segundo conteo en la semana y sin saldo negativo. | `routes/conteoSemanal.js` | T-CON-08…12b |
| 6 | Semana: rango 1–53, forma canónica (`S01` → `S1`) y zona horaria del Dojo (`DOJO_TIMEZONE`, por defecto `America/Mexico_City`). | `services/semanaService.js` | T-CON-13…16 |
| 7 | Apuestas: sumas redondeadas a 2 decimales, cantidad ≤ 1000, rollback completo ante cualquier fallo → 500. | `routes/apuestas.js` | T-APU-09, 10a/b |
| 8 | Banco: singleton con `_id` fijo, gasto condicional (nunca negativo), deuda con suelo 0 atómico, validación antes de escribir y compensación. | `routes/banco.js` | T-BAN-04…11 |
| 9 | Highscores: `$max` atómico con reintento, validaciones 400/404. | `routes/highscores.js` | T-HSC-02…05 |
| 10 | Rifa: validación de resultados, cosa repetida → 400, `clave` de idempotencia (201/200), DELETE 404. | `routes/dojoRifa.js`, `models/DojoRifa.js` | T-RIF-02…04 |
| 11 | Usuarios: alta solo con `nombre`/`avatar`, `/puntos` sin saldo negativo (409), fotos 413/400. | `routes/usuarios.js` | T-USU-03, 05, 11 |
| 12 | Errores 500 genéricos (`detalle` solo en desarrollo). | `services/respuestas.js` (nuevo) | — |
| 13 | App: conteo con bloqueo de doble toque y aviso si cambia la semana; banco con `allSettled` (solo reintenta los fallidos) y reparto en centavos; rifa con clave de idempotencia; mensajes del servidor visibles. | `app/(tabs)/conteo.tsx`, `banco.tsx`, `dojo.tsx`, `services/api.ts`, `utils/dinero.ts` (nuevo) | T-BAN-12; T-UI ⬜ |
| 14 | Documentación: `03` (índices, DDL, DB-02/03/05/07), `04` (H-06/08/14/17/18/19 y H-27…H-33), `02` (B-08/12/21/22), `01` (RN-01), `05` (contrato nuevo y nota H-04 de `resumen` corregida), `07` nuevo. | `docs/` | — |

### Verificación

```text
Fase roja (antes de corregir): 36/90 pruebas fallando (ver 07-PLAN-PRUEBAS §6).
cd backend && npm test        → 90/90 ✅ en 3 ejecuciones seguidas, 0 omitidas
cd mobile && npx tsc --noEmit → sin errores
npx expo export --platform web → OK
npx expo-doctor               → 20/20 checks passed
npx expo install --check      → dependencias al día
npm run lint                  → 83 errores, idénticos a la línea base 5e6edd4 (0 nuevos)
```

> **No verificado:** la build release de Android no se pudo completar en local (Windows, límite de
> 260 caracteres de ruta en CMake/ninja), así que R8 se verifica en EAS (PR-79 ⬜). Las pruebas de
> interfaz T-UI-01…07 requieren dispositivo (⬜ en `PRUEBAS.md`).
> **Antes de desplegar el backend:** comprobar que producción no tenga conteos duplicados por semana
> (consulta en `03-BASE-DE-DATOS.md` §2.2); si los hay, el índice único no se creará.
> **Decisión (2026-12-05):** un abono mayor que la deuda suma el monto completo al banco; el excedente
> cuenta como ahorro y la deuda queda en 0 (RN-05, T-BAN-03).

---

## 2026-12-04 — Revisión y actualización de la documentación

**Tipo:** documentación
**Motivo:** tras el cambio de semana (lunes a domingo) y la migración a Expo SDK 58, varias partes de
la documentación seguían describiendo el comportamiento anterior (semana ISO/regla propia, SDK 54,
fotos en disco, endpoints incompletos y numeración de pruebas desfasada).

### Cambios

| Archivo | Qué cambió |
|---|---|
| `docs/README.md` | Rango de pruebas `PR-01…PR-82` y fecha de actualización. |
| `docs/01-SRS.md` | Definición de **Semana** (lunes a domingo, cliente + servidor), actor cliente (usa el `total` del backend), entorno (Expo SDK 58 / RN 0.88) y fotos en MongoDB (RF-SIS-03). |
| `docs/04-INGENIERIA-INVERSA.md` | Versiones del frontend (Expo ~58, RN 0.88) y **H-26 resuelto** (el README raíz ya lista todos los endpoints). |
| `docs/05-API.md` | Ejemplos de `semana` alineados a la regla actual (`2026-S48`) y `fotoUrl` con el formato nuevo (`/api/usuarios/:id/foto?v=...`). |
| `PRUEBAS.md` | Fecha y total (82 manuales, A-01…A-15); A-13 reescrita con la regla lunes-domingo; **A-15** nueva (comparación cliente vs servidor, 1.827 días, 0 diferencias). |
| `README.md` | Lista completa de endpoints con marca 🔒 de auth, secciones de Highscores/Rifa/Sistema y flujo de **APK con EAS** (`preview`). |
| `backend/README.md` | Marcas 🔒 corregidas (cancelar apuesta, highscore, eliminar rifa), endpoints de foto GET/DELETE, modelos `RegistroSemanal`/`Apuesta` ampliados, nota de `express-validator` sin uso (H-09) y CORS abierto (H-03). |

### Verificación

```text
Revisión cruzada docs vs código: routes/index.js + requireAuth por ruta → tabla de auth coincide
Semana: A-13/A-15 (10 fechas límite + 1.827 días) → 0 diferencias
Versiones: mobile/package.json → expo ~58.1.1, expo-router ^58.0.34, RN 0.88.1, react 19.3.0
Sin cambios de código en esta entrada (solo documentación).
```

> Pendiente en `PRUEBAS.md`: PR-04, PR-80, PR-81 y PR-82 requieren dispositivo/backend vivo.

---

## 2026-12-04 — Conteo: semana de lunes a domingo y "un conteo por semana" real

**Tipo:** corrección / regla de negocio
**Motivo:** el smash se hace casi siempre el jueves, pero a veces cae martes o miércoles. La etiqueta
de semana se calculaba en bloques de 7 días desde el 1 de enero, así que un jueves y el miércoles
siguiente podían compartir la misma etiqueta y la segunda lista **se rechazaba**. La regla debe seguir
siendo **una por semana**, con semanas de **lunes a domingo contadas desde el primer lunes de enero**,
detectadas por la fecha.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/services/semanaService.js` | `etiquetaSemana` pasa a **lunes a domingo desde el primer lunes de enero** (semana 1 = primer lunes → su domingo; los días previos pertenecen a la última semana del año anterior). Nuevo helper `primerLunesDelAnio`. `ultimasDosSemanas` sigue restando 7 días. |
| `mobile/utils/semana.ts` | **Nuevo.** Misma regla en el cliente: `etiquetaSemana`, `rangoSemana` y `textoRangoSemana` (p. ej. `30 nov – 6 dic`). |
| `mobile/app/(tabs)/conteo.tsx` | Usa `etiquetaSemana()` en lugar de la fórmula local. Se restaura el **bloqueo**: si algún jugador del lote ya tiene `dojos > 0` en la semana, muestra `Conteo de esta semana ya registrado` (con rango de fechas) y no abre el modal de contraseña. Guarda contra doble envío (`if (guardando) return`). |
| `backend/src/routes/conteoSemanal.js` | `POST /` y `POST /batch` responden **409** si el jugador ya tiene dojos de **conteo** (`origen: 'conteo'` o sin `origen`) en esa semana; el lote valida todo antes de escribir. Helper `buscarDojosDeLaSemana`. |
| `mobile/app/(tabs)/_layout.tsx` | `tabBarButton` con cast en el borde: Expo Router 58 trae su propia copia de los tipos de react-navigation (`pressColor`/`hoverEffect.color` como `ColorValue`). Sin cambio de comportamiento. |
| `mobile/components/ui/icon-symbol.tsx` | `MAPPING` pasa a `as const satisfies ...`: en SDK 58 `SymbolViewProps['name']` es una unión y ya no sirve como clave de `Record`. |
| `AGENTS.md`, `.opencode/agents/arquitecto-supersmash.md` | Regla de negocio actualizada: semana de lunes a domingo y un conteo por semana. |

### Impacto

- Dos sesiones seguidas (p. ej. jueves 3 y miércoles 9 de diciembre) caen en semanas distintas
  (`2026-S48` y `2026-S49`) y **ambas se registran**.
- Un segundo envío dentro de la misma semana se rechaza en cliente y servidor; para corregir hay que
  editar el registro existente (`PUT /api/conteo-semanal/:id`).
- Las etiquetas históricas **no se migran**: un registro antiguo conserva su `AAAA-Snn` (regla
  anterior), así que durante unas semanas el agrupado del historial puede quedar desplazado hasta una
  semana. Los puntos no cambian.
- Los movimientos de apuestas no cuentan para el bloqueo (`origen: 'apuesta'`).

### Verificación

```text
node --check backend/src/services/semanaService.js backend/src/routes/conteoSemanal.js → OK
node (10 fechas límite) → 2026-01-01→2025-S52 · 2026-01-05→2026-S1 · 2026-01-11→2026-S1 · 2026-01-12→2026-S2
                          2026-12-03→2026-S48 · 2026-12-09→2026-S49 · 2026-12-31→2026-S52 · 2027-01-01→2026-S52
                          2027-01-04→2027-S1 · 2025-12-29→2025-S52   (todas OK)
comparación cliente vs servidor (1.827 días, 1 ene 2024 – 31 dic 2028) → 0 diferencias
npx tsc --noEmit → exit 0
npx eslint app/(tabs)/conteo.tsx utils/semana.ts → exit 0
```

> **Pendiente (PR-04, PR-80, PR-81):** no se probó en dispositivo ni contra la base real; el APK en
> cola (`ad1d1682`) se subió **antes** de este cambio, así que no lo incluye.

---

## 2026-12-04 — Build de APK en EAS: configuración válida y chequeos previos

**Tipo:** tooling / corrección de configuración
**Motivo:** la primera build en la nube falló (`npm ci` con `package-lock.json` desincronizado tras el
salto a SDK 58). Al revisar se encontraron más causas de fallo: el `eas.json` estaba fuera de esquema
(con `projectId` y `gradle.version` en la raíz, y `keystore` dentro del perfil) y `app.json` declaraba
campos que SDK 58 ya no admite. Además los iconos con extensión `.png` eran en realidad JPG.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `mobile/eas.json` | **Nuevo** (se eliminó el de la raíz, que no era un directorio de proyecto Expo). Perfiles: `development` (dev client, APK), `preview` (**APK instalable, distribución interna**) y `production` (AAB). `cli.appVersionSource: remote`. |
| `mobile/app.json` | Se quitaron `newArchEnabled` (en RN 0.88 la nueva arquitectura es la única) y `android.edgeToEdgeEnabled` (ya no admitido por el esquema de SDK 58); se conserva `sdkVersion: 58.0.0` y `extra.eas.projectId`. |
| `mobile/assets/images/icon.png`, `android-icon-foreground.png`, `favicon.png`, `splash-icon.png` | Reconveridos a PNG real (su contenido era JPG, lo que rompía la validación de assets). |
| `mobile/package.json`, `mobile/package-lock.json` | `npm install` para resincronizar el lock; scripts `verificar-deps` y `sincronizar-deps`. |
| `mobile/scripts/verificar-deps.js`, `mobile/scripts/sincronizar-deps.js` | **Nuevos.** Chequeo previo (lock sincronizado, SDK coherente, scripts críticos) y resincronización con `npm install`. |

### Impacto

- El APK de uso personal se genera con el perfil `preview` (no requiere `expo-dev-client` ni Metro
  corriendo, y embebe `extra.apiUrl` = API de producción).
- El perfil `development` queda disponible pero **no** sirve como APK autónomo.
- Cualquier build futura debe pasar `npm run verificar-deps` antes de lanzarse.

### Verificación

```text
npm install            → up to date, 865 paquetes
npm ci --include=dev   → OK (864 paquetes), sin error de lock
npx expo-doctor        → 19/20 (único fallo: aviso "expo-av unmaintained", no bloquea el build)
npx expo export --platform android → Android Bundled en 32s, 1845 módulos, 29 assets (OK)
eas project:info       → @stefano117/SuperSmashInfo (17506f52-7a7b-4ffd-9df8-594287eab8a0)
```

> **Pendiente (PR-79):** la build real en los servidores de EAS todavía no se ejecutó; la verificación
> anterior solo cubre configuración, dependencias y empaquetado del bundle.

---

## 2026-12-02 — Ruletas: la de Minijuegos elimina al ganador y la de carga avanza sola

**Tipo:** UX/UI / corrección
**Motivo:** (1) en Minijuegos, cada ganador debe salir de la ruleta y reiniciarla al quedar uno;
(2) la ruleta de la pantalla de carga solo avanzaba al tocar la pantalla (el aviso de fin de animación
nativa no llegaba hasta un toque en el dispositivo, que además tiene las animaciones del sistema en 0).

### Cambios

| Archivo | Qué cambió |
|---|---|
| `mobile/components/Ruleta.tsx` | Estado `restantes`/`salieron`: tras cada giro el ganador sale de la ruleta; cuando queda 1 opción se reinicia con todas ("Ruleta reiniciada"). Muestra "QUEDAN n DE m" y "YA SALIERON". Lógica de giro unificada en `iniciarGiro` (botón y agitado). |
| `mobile/app/(tabs)/minijuego.tsx` | `<Ruleta key={opciones.join('|')}>`: la ruleta se remonta (reinicia) si cambian modo, campos o jugadores. |
| `mobile/components/RuletaCarga.tsx` | El paso `girando → resultado` se programa con `setTimeout` (giro + 100 ms) en lugar del callback de `Animated.timing`; ya no depende de tocar la pantalla. Siempre usa los 4 jugadores fijos (Fano, Chino, MikeyN, MikeyB). |

### Verificación realizada

```text
Dispositivo (Expo Go, copia local): ruleta de 6 campos → salieron 4, 3, 5, 1 ("QUEDAN 2 DE 6");
  el giro siguiente dejó 1 opción y la ruleta volvió a mostrar las 6 ("Ruleta reiniciada")
eslint (Ruleta, RuletaCarga, HistorialApuestas, minijuego, conteo) → solo los avisos react-hooks/refs que ya existían en HEAD
tsc --noEmit → sin errores en los archivos tocados
```

> **Pendiente (PR-60, PR-77):** la ruleta de carga con el cambio por temporizadores **no se pudo probar en
> el dispositivo** (se desconectó durante la sesión). Hay que abrir la app con el servidor dormido, sin
> tocar la pantalla, y comprobar que avanza sola.

---

## 2026-12-02 — Apuestas: lógica verificada, rol por jugador, historial claro y puntos atómicos

**Tipo:** correctitud / UX
**Motivo:** garantizar que las apuestas (2, 3, 4 o más jugadores) nunca dupliquen puntos y solo usen
puntos existentes, mostrar quién es ganador/perdedor y dejar claro en el historial semanal qué puntos
vienen del conteo normal y qué cambios vinieron de apuestas. Se encontraron además vías que podían
duplicar o pisar puntos fuera de las apuestas.

### Reglas (RN-04, RN-11)

- Dojos: el elegido **gana** `cantidad × (n−1)` y cada uno de los demás pierde `cantidad` (4 × 0.5 → +1.5 / 3 × −0.5).
- Pendejos, mimidos, castitontos y chescos: el elegido es el **perdedor** y recibe `cantidad × (n−1)`; los demás se libran con `−cantidad` (mimidos 4 × 0.5 → perdedor +1.5, resto −0.5).
- La suma de movimientos es siempre 0; nadie queda en negativo; resolver dos veces no mueve nada.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/routes/apuestas.js` | El elegido debe ser participante **dentro del mismo filtro del reclamo atómico** (ya no pasa por un estado intermedio). Rollback también si falla el abono. `rol` (`ganador`/`perdedor`) y `detalle` por jugador (`Ganó…`, `Perdió…`, `Se libró de…`). `populate('cambios.usuario')` en listados y en la respuesta. |
| `backend/src/models/Apuesta.js`, `RegistroSemanal.js` | Nuevo campo `rol` (`cambios[].rol` y `RegistroSemanal.rol`). |
| `backend/src/services/puntosService.js` | **Nuevo.** `leerPuntos` (valida números finitos y redondea a 2 decimales) e `incrementosNoNulos`. |
| `backend/src/routes/conteoSemanal.js` | Crear, lote y editar usan `$inc` atómico en lugar de `doc.x += n; save()` (podía pisar una apuesta concurrente) y validan números (`"abc"` → 400; el lote valida todo antes de escribir). |
| `backend/src/routes/usuarios.js` | `PUT /:id` solo acepta `nombre` y `avatar` (antes aceptaba cualquier campo, incluidos los puntos); `PUT /:id/puntos` usa `$inc` y valida números. |
| `mobile/types/index.ts` | `RolApuesta`, `CambioApuesta`, `RegistroSemanal.rol`. |
| `mobile/components/HistorialApuestas.tsx` | **Nuevo.** Agrupa los movimientos por apuesta: título (tipo, nº de jugadores), 🏆/💀 por jugador, detalle y cambio. Se usa en el historial reciente y en el completo. |
| `mobile/app/(tabs)/conteo.tsx` | Historial reciente: "📋 CONTEO NORMAL" y "🎲 CAMBIOS POR APUESTAS" separados. Historial completo: misma separación por semana, el conteo normal (editable) arriba y las apuestas (no editables) abajo; el contador muestra "n conteo · m apuesta(s)". |
| `mobile/app/(tabs)/minijuego.tsx` | La tarjeta "APUESTA RESUELTA" lista el cambio de cada jugador con 🏆/💀 (con datos del servidor); el pozo explica cuánto recibe el elegido y cuánto pierde cada otro. |

### Verificación realizada

```text
Script temporal (Express + fetch sobre las rutas reales, mongod local en puerto aislado) → 8 bloques en verde (PRUEBAS A-14):
  dojos 4×0.5: ganador 3 → 4.5, perdedores 3 → 2.5, suma igual; historial 4 registros origen=apuesta, 1 ganador/3 perdedores
  6 resoluciones simultáneas → 1×200, 5×409; sin duplicar
  mimidos 4×0.5: perdedor 1 → 2.5, resto 1 → 0.5; roles y detalle correctos
  saldo gastado antes de resolver → 400, rollback, sigue pendiente, sin historial; no participante → 400
  2 y 3 jugadores conservan puntos; 1 jugador → 400
  20 conteos concurrentes + 1 resolución → saldos exactos (ningún $set pisó un $inc)
  "abc" → 400 sin escribir; PUT /usuarios/:id con dojos:999 → ignorado/400; /puntos suma deltas
Dispositivo (Expo Go + backend local): historial reciente muestra "📋 CONTEO NORMAL" y el bloque de apuesta
  (🏆 Fano +1.5 · 💀 Chino/MikeyN/MikeyB −0.5)
tsc --noEmit / eslint → sin errores nuevos en los archivos tocados
```

> **Pendiente en dispositivo (PR-68 historial completo, PR-76):** no se pudo completar la prueba de crear/resolver
> una apuesta desde la pantalla ni abrir el historial completo (el dispositivo pasó a Spacedesk).
> **Despliegue:** el backend de Render debe redesplegarse para tener `rol`, `$inc` en conteo y las validaciones;
> la app es compatible con el backend anterior (sin `rol` solo omite los emojis de rol).
> Las apuestas ya duplicadas antes de esta corrección no se recalculan.

---

## 2026-12-02 — Migración a Expo SDK 58 y ejecución en dispositivo Android

**Tipo:** mantenimiento / compatibilidad
**Motivo:** Expo Go del dispositivo era SDK 58 y el proyecto seguía en SDK 54 (con `expo`/`expo-router`
en 58 pero el resto de paquetes sin alinear), por lo que Metro no respondía y Expo Go mostraba
"Something went wrong".

### Cambios

| Archivo | Qué cambió |
|---|---|
| `mobile/package.json`, `mobile/package-lock.json` | `npx expo install --fix -- --legacy-peer-deps` alineó dependencias al SDK 58 (React Native 0.88, React 19.3, etc.). |
| `mobile/app.json` | `sdkVersion: "58.0.0"`. |
| `mobile/app/(tabs)/banco.tsx`, `mobile/components/games/{FlappyYoshi,PacManGame,SnakeGame,TetrisGame}.tsx` | `StyleSheet.absoluteFillObject` (eliminado en RN) → `StyleSheet.absoluteFill`. |
| `mobile/app/(tabs)/conteo.tsx` | Restaurado `useFocusEffect` (import faltante rompía la pantalla) y `router.push('/(tabs)/tabla')` (`Link.push` no existe). |
| `mobile/app/(tabs)/_layout.tsx` | `tabla` ya no usa `href: null` (en expo-router 58 equivale a `hidden: true` y la ruta deja de ser navegable, por lo que 📊 redirigía a Inicio): ahora oculta solo el botón con `tabBarItemStyle: { display: 'none' }`. `Tabs` usa `backBehavior="history"` para que "atrás" desde Tabla regrese a Conteo y no a Inicio. |

### Verificación realizada

```text
npx expo install --check → Dependencies are up to date
npx expo start --android --offline → bundle OK (2001 módulos); la app carga en Expo Go (SM_T220)
Dispositivo: Conteo → 📊 abre "TABLA GLOBAL"; atrás regresa a "CONTEO SEMANAL"; la barra conserva 5 pestañas
npx tsc --noEmit → pendiente: errores de tipos en (tabs)/_layout.tsx (tabBarButton) y ui/icon-symbol.tsx
```

> Pendiente: corregir los errores de `tsc`, ejecutar `npm run lint` y recorrer los flujos en `PRUEBAS.md`
> (⬜). `expo-av` sigue en `package.json` pero no se usa en el código.

---

## 2026-12-02 — B-09: un solo cálculo de `total` y exportación real (H-12)

**Tipo:** mantenibilidad / correctitud
**Motivo:** `tabla.tsx` recalculaba el total (`dojos − pendejos − mimidos − castitontos`) además del
virtual del backend: dos fuentes de verdad para `RN-01`. Además, el botón **Exportar** mostraba un
mensaje obsoleto ("configura el backend") aunque `GET /api/tabla-global/exportar` ya genera el XLSX.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `mobile/app/(tabs)/tabla.tsx` | Usa `usuario.total` del backend y solo ordena; no recalcula. El botón de exportar abre el XLSX real en el navegador (`Linking.openURL`). |
| `mobile/services/api.ts` | Nuevo `getExportUrl()` con la URL pública del XLSX. |

### Verificación realizada

```text
cd mobile && npx tsc --noEmit → OK
cd mobile && npm run lint     → 0 errores/warnings
```

> La descarga del archivo en dispositivo queda pendiente en `PR-75` (requiere abrir el navegador).

---

## 2026-12-02 — B-13: regla de semana fijada y segura ante DST (H-10)

**Tipo:** correctitud / documentación
**Motivo:** la semana se calculaba con `Math.floor((hoy - 1 de enero) / 24 h)`, lo que podía desviarse
un día cuando cambia el horario de verano (el día dura 23 o 25 h). Además no estaba escrito en `docs/`
que la semana es una **regla propia** (semana 1 = 1–7 de enero) y no ISO-8601.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/services/semanaService.js` | `etiquetaSemana()` calcula los días con `Date.UTC(año, mes, día)` y redondeo: inmune a DST. |
| `mobile/app/(tabs)/conteo.tsx` | Misma fórmula (días UTC) y comentario que apunta a `semanaService.js`. |
| `docs/` | Se documenta la regla propia (SRS, requisitos RN-02, hallazgo H-10) y se descarta migrar a ISO-8601 para no romper las etiquetas históricas. |

### Verificación realizada

```text
node -e "require('./src/services/semanaService')…" con 8 fechas límite → OK
  2026-01-01 → 2026-S1; 2026-01-07 → 2026-S1; 2026-01-08 → 2026-S2
  2026-03-08 → 2026-S10; 2026-07-01 → 2026-S26; 2026-09-07 → 2026-S36
  2026-12-31 → 2026-S53; 2024-12-31 → 2024-S53
cd mobile && npx tsc --noEmit → OK
cd mobile && npm run lint     → 0 errores/warnings
```

---

## 2026-12-02 — B-06: fotos de perfil persistentes en MongoDB (H-16)

**Tipo:** correctitud / datos
**Motivo:** las fotos se guardaban en `uploads/avatars` del contenedor de Render, cuyo disco es
**efímero**: cada redespliegue borraba todas las fotos y los avatares quedaban rotos. Además, el
endpoint estático no controlaba el tipo servido ni la caché.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/models/Usuario.js` | Nuevos `fotoData` (Buffer) y `fotoMime` (String) con `select: false`: no se envían en los listados. |
| `backend/src/routes/usuarios.js` | Multer usa `memoryStorage` (sin escribir en disco); la foto se guarda en el documento. Nuevo `GET /:id/foto` que sirve los bytes con su `Content-Type` y caché larga (la URL lleva `?v=`). Compatibilidad: las fotos antiguas `/uploads/...` se siguen sirviendo desde disco. `DELETE` limpia el binario y el archivo antiguo. `DELETE /usuarios/:id` también borra la foto. |
| `mobile/services/api.ts` | `getFotoUrl` reconoce las rutas `/api/...` además de `/uploads/...`. |
| `mobile/components/Avatar8Bit.tsx` | Si la imagen falla (foto perdida), cae al avatar 8-bit en lugar de mostrar un hueco. |

### Comportamiento

- La foto sobrevive a reinicios y redespliegues; se sirve desde la API (misma base de datos).
- Los listados (`/usuarios`) no cargan el binario: el tamaño de la respuesta no cambia.
- Al reemplazar o eliminar la foto se libera el espacio del binario anterior.
- Las fotos subidas antes del cambio siguen funcionando mientras el archivo exista en disco.

### Verificación realizada

```text
node --check (usuarios.js, models/Usuario.js) → OK
cd mobile && npx tsc --noEmit               → OK
cd mobile && npm run lint                   → 0 errores/warnings

Integración real (backend local + MongoDB, usuario temporal y limpieza al final):
  subir PNG 1×1 (multipart en memoria)                    → 200, fotoUrl=/api/usuarios/:id/foto?v=...
  GET /usuarios                                           → no expone fotoData/fotoMime
  Usuario.findById (sin select)                           → fotoData oculto
  Usuario.findById.select('+fotoData +fotoMime')          → binario y mime guardados
  GET de fotoUrl                                          → 200, image/png, bytes idénticos
  foto antigua /uploads/... en disco                      → 200 (compatibilidad)
  DELETE foto                                             → 200; GET posterior → 404
  subir + DELETE usuario                                  → la foto queda inaccesible (404)
  limpieza                                                → usuario, apuestas, registros y archivo temporal eliminados
```

---

## 2026-12-02 — B-05: borrado lógico de jugadores (H-15)

**Tipo:** integridad / datos
**Motivo:** `DELETE /api/usuarios/:id` hacía `findByIdAndDelete`, dejando huérfanos `RegistroSemanal`,
`Highscore`, `Transaccion` y apuestas que apuntaban al jugador. Al abrir el historial o una apuesta,
el nombre aparecía vacío. Además se podía borrar a alguien con deuda o con una apuesta pendiente en
la que otros ya habían apostado.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/models/Usuario.js` | Nuevo campo `activo` (default `true`): borrado lógico. |
| `backend/src/routes/usuarios.js` | `DELETE` marca `activo: false`, borra la foto del disco y rechaza (**409**) si hay deuda (`deuda > 0`) o apuestas `pendiente`. `GET /` solo lista activos. `POST /` reactiva un jugador eliminado con el mismo nombre y puntos a cero. Validación de `ObjectId`. |
| `backend/src/routes/tablaGlobal.js` | Tabla, resumen y exportación excluyen jugadores eliminados; el resumen ignora referencias huérfanas antiguas. |
| `backend/src/routes/banco.js` | `GET /banco/usuarios` excluye eliminados. |
| `backend/src/routes/apuestas.js` | No se puede apostar con un jugador eliminado. |
| `backend/src/routes/conteoSemanal.js` | `POST /` y `POST /batch` validan que el jugador exista y esté activo; el lote valida **todos** antes de escribir (si uno falla, no se guarda ninguno). |
| `backend/src/seed.js` | Nombres iniciales alineados: `Fano`, `Chino`, `MikeyN`, `MikeyB`. |
| `mobile/types/index.ts` | `Usuario.activo?: boolean`. |
| `mobile/app/(tabs)/conteo.tsx` | La confirmación de borrado explica que se archiva y que el historial se conserva. |

### Comportamiento

- El jugador eliminado desaparece de usuarios, tabla global, deudas del banco y selectores de apuestas
  y conteo, pero su historial y sus apuestas resueltas siguen mostrando su nombre.
- No se puede eliminar mientras tenga deuda o una apuesta pendiente; primero hay que regularizarla.
- Si se vuelve a crear un jugador con el mismo nombre, se reactiva el mismo documento con puntos y
  deuda a cero (no falla por el índice único).

### Verificación realizada

```text
node --check (usuarios.js, conteoSemanal.js, apuestas.js, models/Usuario.js) → OK
cd mobile && npx tsc --noEmit                                              → OK
cd mobile && npm run lint                                                  → 0 errores/warnings

Integración real (backend local + MongoDB, usuarios temporales, limpieza al final):
  alta de 2 jugadores                                          → 201, activo=true
  eliminar con deuda 5                                         → 409; sigue listado
  eliminar con apuesta pendiente                               → 409; sigue listado
  cancelar apuesta y eliminar                                  → 200; ya no aparece en /usuarios, /tabla-global ni /banco/usuarios
  segundo DELETE                                               → 409
  historial del eliminado                                      → el registro sigue y resuelve su nombre
  conteo individual y lote con eliminado                        → 400; el lote no guarda registros parciales
  crear de nuevo el mismo nombre                               → 201, mismo _id, puntos a cero, activo=true
  limpieza                                                     → usuarios/apuestas/registros temporales eliminados
```

---

## 2026-12-02 — Apuestas: saldo validado, resolución atómica e historial separado (H-06/H-07, B-04)

**Tipo:** correctitud / integridad / UX
**Motivo:** la resolución de apuestas restaba y sumaba con `read-modify-save`, sin validar saldo ni
bloquear dobles envíos. Un doble toque (o dos dispositivos) podía **duplicar puntos**, y un perdedor
sin saldo quedaba en negativo. Además, los movimientos de apuestas no se distinguían del conteo
normal en el historial semanal.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/routes/apuestas.js` | Validación de participantes/tipo/cantidad; **saldo obligatorio** al crear; **reclamo atómico** al resolver (`pendiente → resuelta`, segunda petición **409**); débitos con `$inc` y filtro `[tipoPunto] >= cantidad`; rollback si falla un débito; movimientos en `RegistroSemanal` con `origen: 'apuesta'`; cancelación atómica. |
| `backend/src/models/Apuesta.js` | `participantes` valida ≥ 2; `cantidad` con mínimo 0.01 y `Number.isFinite`; nuevos `semana`, `cambios[]` y `resueltaEn`. |
| `backend/src/models/RegistroSemanal.js` | Nuevos `origen` (`conteo`/`apuesta`), `apuesta` (ref) y `detalle`. |
| `backend/src/routes/conteoSemanal.js` | Fuerza `origen: 'conteo'` al crear; **bloquea** editar registros de apuestas (400). |
| `mobile/app/(tabs)/minijuego.tsx` | Etiqueta **GANADOR** con dojos y **PERDEDOR** con el resto; muestra pozo y neto; acepta decimales (coma o punto); avisa y bloquea si falta saldo; cancelación real contra la API; feedback del resultado en pantalla. |
| `mobile/app/(tabs)/conteo.tsx` | Historial reciente separa el conteo normal de "🎲 CAMBIOS POR APUESTAS"; el historial completo marca las filas de apuesta y oculta su edición; el historial se refresca al volver a la pestaña. |
| `mobile/types/index.ts`, `mobile/services/api.ts` | Tipos de `Apuesta`/`RegistroSemanal` y `crearApuesta` con `TipoPunto`. |

### Comportamiento

- **2 o más jugadores** (sin repetir). Cada uno debe tener al menos `cantidad` del tipo apostado.
- **Dojos:** el elegido es el ganador y recibe `cantidad × nºPerdedores`; cada perdedor aporta
  `cantidad`. Ejemplo: 4 × 0.5 → ganador **+1.5**, perdedores **−0.5**.
- **Mimidos / pendejos / castitontos / chescos:** el elegido es el **perdedor** y recibe el mismo
  neto; el resto pierde `cantidad`. La suma de puntos se conserva.
- La resolución solo puede ocurrir **una vez**; un segundo intento responde **409** sin mover nada.
- Si el saldo cambió desde la creación, la resolución devuelve **400**, revierte los débitos ya
  aplicados y deja la apuesta `pendiente`.
- El historial semanal muestra las apuestas como filas aparte, con `detalle` y el delta; no son
  editables a mano. Los registros de conteo normal no se mezclan.

### Verificación realizada

```text
node --check (apuestas.js, Apuesta.js, RegistroSemanal.js, conteoSemanal.js) → OK
cd mobile && npx tsc --noEmit                                              → OK
cd mobile && npm run lint                                                  → 0 errores/warnings
cd mobile && npx expo export --platform web                                → 1111 módulos, 15 rutas

Integración real (backend local + MongoDB, 5 usuarios temporales, limpieza al final):
  login                                                        → 200
  crear 4 × 0.5 dojos                                          → 201
  resolver con no participante                                 → 400 (sin mover puntos)
  resolver con A                                               → 200; A +1.5, B/C/D -0.5
  segunda resolución                                           → 409; saldos sin cambios
  historial semanal                                            → 4 filas origen=apuesta (+1.5 / -0.5)
  crear con saldo insuficiente                                 → 400
  4 × 0.5 mimidos (perdedor B)                                 → B +1.5, A/C/D -0.5
  cancelar pendiente                                           → 200; resolverla → 409; sin cambios
  apuesta de 2 jugadores                                       → ganador +0.5, perdedor -0.5
  suma de dojos y mimidos de los temporales                    → se conserva (5 y 5)
  limpieza                                                     → usuarios/apuestas/registros temporales eliminados
```

> Pendiente la prueba en dispositivo (`PR-63`…`PR-68`): la lógica de API está verificada, pero el
> flujo táctil (dobles toques, teclado decimal y feedback visual) requiere dispositivo/emulador.

---

## 2026-12-02 — B-03: filtro de "últimas 2 semanas" corregido (H-04 y H-11)

**Tipo:** correctitud / datos
**Motivo:** `GET /conteo-semanal/ultimas-dos-semanas` y `GET /tabla-global/resumen` comparaban
`semana` (String `AAAA-Snn`) con un `Date`. MongoDB hace *type bracketing*: al no coincidir los
tipos, la consulta devolvía **0 registros**. Consecuencias: el historial reciente aparecía vacío y la
validación de "un dojo por semana" no encontraba registros.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/services/semanaService.js` | **Nuevo.** `etiquetaSemana()` (misma regla que `conteo.tsx`), `ultimasDosSemanas()`, `filtroUltimasDosSemanas()` y `normalizarSemana()`. |
| `backend/src/routes/conteoSemanal.js` | `ultimas-dos-semanas` usa el filtro por etiquetas. `POST /` y `POST /batch` validan la semana: vacía → semana actual; formato distinto de `AAAA-Snn` → **400** (H-11). |
| `backend/src/routes/tablaGlobal.js` | `/resumen` usa el mismo filtro. |

### Comportamiento

- El filtro busca las etiquetas de **la semana actual y la anterior** (p. ej. `2026-S47`, `2026-S48`).
- Los registros antiguos con `semana` en formato inválido se incluyen por `createdAt` dentro de los
  últimos 14 días, para no perder historial mientras se normalizan.
- Ya no se puede guardar una semana con formato ISO por accidente.

### Verificación realizada

```text
node --check src/services/semanaService.js / conteoSemanal.js / tablaGlobal.js   → OK
etiquetaSemana(2026-12-02) = 2026-S48 ; ultimasDosSemanas = [2026-S47, 2026-S48]
normalizarSemana(undefined) = semana actual ; normalizarSemana(ISO) = null

Contra la base real (solo lectura, 180 registros):
  query ANTIGUA { semana: { $gte: Date } }  → 0 registros
  query NUEVA                               → 4 registros (2026-S48)

Backend local (PORT=3998) + API real:
  login                                  → 200 (token ok)
  GET /conteo-semanal/ultimas-dos-semanas → 200, 4 registros
  GET /tabla-global/resumen              → 200, 4 usuarios con sumas de la semana
  POST /conteo-semanal (semana ISO)      → 400 "La semana debe tener el formato AAAA-Snn"
  POST /conteo-semanal/batch (semana mala) → 400 (sin escribir nada)
```

> No se probó en dispositivo (no aplica: sin cambios en mobile). `tabla.tsx` consume el resumen y
> ahora recibe datos reales de las dos últimas semanas.

---

## 2026-12-01 — Endurecer `.gitignore` y limpiar secretos del repositorio

**Tipo:** seguridad / higiene de repositorio
**Motivo:** durante la configuración de Render se expusieron en una captura la contraseña de MongoDB
Atlas, `APP_PASSWORD` y `AUTH_SECRET`. Aunque esos valores viven en variables de entorno (no en el
código), conviene (1) blindar los patrones de `.gitignore` y (2) dejar de imprimir contraseñas en la
documentación versionada.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `.gitignore` | Patrones `*.env` / `.env.*` con excepción explícita de `*.env.example`. |
| `mobile/.gitignore` | Mismos patrones (antes solo ignoraba `.env*.local`; dependía del `.gitignore` raíz). |
| `.opencode/agents/arquitecto-supersmash.md` | Regla de seguridad actualizada: sin contraseñas en el repo, `.env` fuera de git y rotación de secretos filtrados. |
| `docs/06-CAMBIOS.md` | Eliminada la contraseña literal de la entrada de B-01 (queda descrita sin el valor). |

### Comportamiento

- `git check-ignore` sigue ignorando `backend/.env` y `mobile/.env`; los `*.env.example` siguen
  versionados.
- Ningún archivo rastreado contiene ya contraseñas o claves reales.

### Verificación realizada

```text
git grep de los secretos filtrados (password Atlas, APP_PASSWORD, AUTH_SECRET) → 0 coincidencias
git ls-files | Select-String "\.env"                   → solo *.env.example
git check-ignore -v backend/.env mobile/.env           → ignorados
```

> **Acción manual pendiente (no verificable desde el repo):** rotar en Atlas la contraseña del
> usuario de MongoDB y regenerar `AUTH_SECRET` en Render, tal como se recomendó. No hay forma de
> comprobar la rotación desde aquí.

---

## 2026-12-01 — Ruleta offline en la pantalla de carga

**Tipo:** UX/UI
**Motivo:** la espera de conexión (cold start del hosting gratuito) era una pantalla estática con
puntos suspensivos. Se añadió un sorteo animado que entretiene sin depender de la red.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `mobile/components/RuletaCarga.tsx` | **Nuevo.** Ruleta 100 % offline con 4 jugadores (Fano, Chino, MikeyN, MikeyB). Gira sola, elimina al elegido en cada vuelta, corona al último y reinicia el ciclo. Sin red, sin acelerómetro y sin botones. |
| `mobile/components/ruletaGeometria.ts` | **Nuevo.** Geometría SVG y cálculo de rotación compartidos por ambas ruletas. |
| `mobile/components/Ruleta.tsx` | Usa la geometría compartida (se eliminó el cálculo duplicado). Comportamiento intacto. |
| `mobile/components/ServerWakeScreen.tsx` | Muestra `RuletaCarga` en lugar del icono giratorio; el icono de error `!` se conserva para el estado fallido. |

### Comportamiento

- Ciclo: espera 0.6 s → giro 1.9 s → anuncia al elegido 1 s → lo elimina.
- Con 4 jugadores se necesitan 3 giros; al quedar uno se muestra la tarjeta **🏆 campeón** 2.2 s y
  vuelve a empezar con los cuatro.
- Los eliminados aparecen tachados bajo la ruleta.
- La rotación se acumula entre giros, así que la ruleta no "salta" al empezar cada vuelta.
- Si el servidor responde a la primera, la pantalla desaparece y la ruleta nunca llega a montarse.

### Verificación realizada

```text
npx tsc --noEmit                       → 0 errores
npm run lint                           → 0 errores, 0 warnings
npx expo export --platform web         → bundle correcto
Render en navegador (build web apuntando a una API inexistente):
  - se ven los 4 jugadores en la ruleta
  - "SALIÓ: MikeyB" + Fano tachado tras el primer giro
  - "🏆 Chino — ¡GANÓ LA RULETA!" con Fano/MikeyB/MikeyN tachados
  - sin errores de consola propios (solo los fetch fallidos esperados)
```

> Pendiente en dispositivo real: validar que se vea bien en pantallas pequeñas y que no consuma
> batería de más (ver `PRUEBAS.md`).

---

## 2026-12-01 — B-02: autorización en todas las mutaciones (H-02 resuelto)

**Tipo:** seguridad
**Motivo:** tras B-01, quedaban `POST/PUT/DELETE` abiertos en `usuarios`, `dojo-rifa`, `highscores`
y `DELETE /api/apuestas/:id`. Cualquiera con la URL podía crear, editar o **borrar jugadores**, subir
fotos, inyectar récords o guardar rifas sin credenciales.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/routes/usuarios.js` | `requireAuth` en `POST /`, `PUT /:id`, `PUT /:id/puntos`, `DELETE /:id`, `POST /:id/foto`, `DELETE /:id/foto`. |
| `backend/src/routes/dojoRifa.js` | `requireAuth` en `POST /` y `DELETE /:id`. |
| `backend/src/routes/highscores.js` | `requireAuth` en `POST /`. |
| `backend/src/routes/apuestas.js` | `requireAuth` en `DELETE /:id` (cancelar). |
| `mobile/hooks/useAuthGate.ts` | **Nuevo.** Hook que ejecuta la acción si ya hay token o pide la contraseña y la ejecuta al confirmar. |
| `mobile/app/(tabs)/conteo.tsx` | Crear jugador, guardar perfil/foto y eliminar jugador piden autorización; error real del servidor al eliminar. |
| `mobile/app/(tabs)/dojo.tsx` | Guardar la rifa en el servidor pide autorización. |
| `mobile/app/(tabs)/minijuego.tsx` | Elegir jugador para récords arcade pide autorización (escribe en `highscores`). |
| `mobile/services/api.ts` | `authHeaders()` reutilizable; la subida de foto envía `Authorization` y devuelve `ApiError` con `status`. |

### Comportamiento

- **Todas** las mutaciones (`POST`/`PUT`/`DELETE`) exigen `Authorization: Bearer <token>`.
- Solo las lecturas `GET` (tablas, historiales, récords, rifas) son públicas.
- En la app, el primer flujo sensible de la sesión pide la contraseña; después reutiliza el token
  en memoria (12 h) sin volver a preguntar.
- Los juegos arcade abiertos por easter egg (sin jugador seleccionado) no escriben nada, así que no
  piden contraseña.

### Verificación realizada

```text
node --check backend/src/**/*.js                              → OK
npm start + GET /health                                       → 200 (MongoDB conectado)
POST /api/auth/login                                          → 200 + token

sin token → 401:
  POST /api/usuarios
  PUT  /api/usuarios/:id
  DELETE /api/usuarios/:id
  POST /api/dojo-rifa
  DELETE /api/dojo-rifa/:id
  POST /api/highscores

con token → llega al handler (no 401):
  DELETE /api/usuarios/:id        → 404 (id inexistente)
  POST   /api/dojo-rifa (vacío)   → 400 (validación)
  POST   /api/highscores (vacío)  → 400 (validación)

GET /api/usuarios                                             → 200 (lectura pública)

npx tsc --noEmit                                              → 0 errores
npm run lint                                                  → 0 errores, 0 warnings
```

---

## 2026-12-01 — B-01: autenticación movida al backend (H-01 resuelto)

**Tipo:** seguridad
**Motivo:** la contraseña compartida estaba **hardcodeada** en el bundle de la app
(`mobile/components/PasswordModal.tsx`), por lo que cualquiera podía extraerla del APK/web. La
validación ocurría solo en el cliente y la API aceptaba cualquier mutación sin credenciales.

### Cambios

| Archivo | Qué cambió |
|---|---|
| `backend/src/services/authService.js` | **Nuevo.** Valida `APP_PASSWORD` con `timingSafeEqual` y emite/verifica tokens HMAC-SHA256 (`AUTH_SECRET`, 12 h). |
| `backend/src/middleware/requireAuth.js` | **Nuevo.** Exige `Authorization: Bearer <token>`; `401` si falta/es inválido, `503` si no está configurado. |
| `backend/src/routes/auth.js` | **Nuevo.** `POST /api/auth/login` con límite de 5 intentos / 15 min por IP (`429`). |
| `backend/src/routes/index.js` | Monta `/api/auth`. |
| `backend/src/routes/conteoSemanal.js` | `requireAuth` en `POST /`, `POST /batch`, `PUT /:id`. |
| `backend/src/routes/banco.js` | `requireAuth` en `POST /pago` y `POST /gasto`. |
| `backend/src/routes/apuestas.js` | `requireAuth` en `POST /` y `POST /:id/resolver`. |
| `backend/.env.example` | **Nuevo.** Documenta `APP_PASSWORD` y `AUTH_SECRET`. |
| `mobile/services/api.ts` | Token en memoria, `login()`, cabecera `Authorization` automática en `fetchApi` y `ApiError` con `status`. |
| `mobile/components/PasswordModal.tsx` | Eliminada `SECURE_PASSWORD`; ahora valida contra la API, muestra spinner y mensajes por código (401/429/503). |
| `mobile/app/(tabs)/minijuego.tsx` | Resolver una apuesta exige contraseña (antes movía puntos sin autorización). |
| `mobile/.env.example` | Eliminada `PASSWORD_SECRET` (nunca se usó). |

### Comportamiento

- La contraseña **ya no existe en el código del cliente**.
- El token se guarda **solo en memoria**: al reiniciar la app se pide de nuevo.
- Protegidas: conteo (crear/lote/editar), banco (pago/gasto), apuestas (crear/resolver).
- **Siguen abiertas** (pendiente B-02): mutaciones de `usuarios`, `highscores` y `dojo-rifa`.

### Verificación realizada

```text
node --check backend/src/**/*.js                      → OK
node <script de integración auth>                      → 401 incorrecta / 200 correcta /
                                                         401 sin token / 401 token manipulado /
                                                         429 tras 5 fallos
npm start + GET /health                                → 200 OK (MongoDB Atlas conectado)
POST /api/auth/login (real)                            → 200 + token
POST /api/banco/pago, /api/conteo-semanal/batch, /api/apuestas sin token → 401
npx tsc --noEmit                                       → 0 errores
npm run lint                                           → 0 errores, 0 warnings
npx expo export --platform web                         → bundle correcto
```

**Configuración aplicada:** se añadieron `APP_PASSWORD` y `AUTH_SECRET` al `backend/.env` local
(archivo ignorado por git). Se recomienda **rotar la contraseña** porque la anterior estuvo expuesta
en el repositorio.

---

## 2026-12-01 — Verificación ampliada y checklist de pruebas

**Tipo:** verificación / QA
**Motivo:** cerrar la verificación estática con una prueba real de bundling y dejar registrado lo que
solo puede validarse en dispositivo.

### Verificaciones ejecutadas

| ID | Comando | Resultado |
|----|---------|-----------|
| A-01 | `cd mobile && npm run lint` | ✅ 0 errores, 0 warnings |
| A-02 | `cd mobile && npx tsc --noEmit` | ✅ sin errores |
| A-03 | `cd mobile && npx expo export --platform web` | ✅ 1108 módulos, 15 rutas exportadas |
| A-04 | `node --check` sobre `backend/src/**/*.js` | ✅ sin errores de sintaxis |

### Archivos añadidos

| Archivo | Contenido |
|---|---|
| `PRUEBAS.md` | Checklist de 46 pruebas (A-01…A-05 ejecutadas, PR-01…PR-46 pendientes) y resumen del backlog. |

### Verificación realizada

El bundle web se generó completo, lo que confirma que todos los imports y rutas de `expo-router`
resuelven correctamente tras los cambios de la entrada anterior.

---

## 2026-12-01 — Limpieza de warnings y pulido de calidad

**Tipo:** corrección + mejora de UX
**Motivo:** `npm run lint` quedaba en 15 warnings que ocultaban problemas reales (autoguardado roto,
récords que nunca se guardaban, animaciones sin limpieza). Se buscó dejar el diagnóstico limpio y
cerrar deuda técnica funcional.

### Cambios

| Archivo | Qué cambió | Por qué |
|---|---|---|
| `mobile/app/(tabs)/conteo.tsx` | Eliminado import y estado sin uso. Añadido `useEffect` que llama a `guardarDatosLocal` al cambiar los puntos. `catch (error)` → `catch`. | El **autoguardado del conteo estaba roto**: la función existía pero nunca se invocaba, así que cerrar la app perdía los puntos en curso. |
| `mobile/app/(tabs)/dojo.tsx` | Persistencia movida al `useEffect`; se elimina la función duplicada. Se añade `datosCargados` (ref) para no sobrescribir con `[]` antes de leer `AsyncStorage`. | Evita perder la rifa guardada en el primer render (condición de carrera lectura/escritura). |
| `mobile/app/(tabs)/index.tsx` | Eliminado `Dimensions`/`width` sin uso. Las animaciones se guardan en variables y se detienen en el `cleanup`. | Evita fugas de animaciones al desmontar la pantalla. |
| `mobile/app/(tabs)/minijuego.tsx` | Nuevo selector **"JUGADOR PARA RÉCORDS"** que asigna `jugadorActivo`. | **Cierra H-05 / B-07**: antes `usuarioId` siempre era `undefined` y los highscores nunca se guardaban. |
| `mobile/app/(tabs)/tabla.tsx` | Se deja de destructurar `usuarios` (no se usaba). `catch (error)` → `catch`. | Limpieza. |
| `mobile/components/FormularioPuntos.tsx` | `valoresIniciales` se desestructura y el efecto depende de sus campos; default `VALORES_CERO` estable. | Cumple `react-hooks/exhaustive-deps` sin re-ejecutar el efecto por identidad del objeto. |
| `mobile/components/PointInput.tsx` | Eliminado `CategoryIcons` del import. | No se usaba. |
| `mobile/components/Ruleta.tsx` | `girarConIntensidad` envuelto en `useCallback` y expuesto vía ref al listener del acelerómetro. | Cumple `exhaustive-deps` **sin** re-suscribir el acelerómetro en cada render. |

### Impacto en comportamiento

- **Conteo semanal:** ahora sí persiste el avance en `AsyncStorage` (RF-CON-01).
- **Rifa del Dojo:** la carga inicial ya no puede borrar la lista guardada (RN-08).
- **Arcade:** los récords se guardan cuando se elige jugador (RF-HSC-03 / H-05).
- **Ruleta:** misma mecánica de agitado, con menos re-suscripciones.
- **Inicio:** las animaciones se detienen al salir de la pantalla.

### Verificación realizada

```text
cd mobile && npm run lint    →  LINT_EXIT=0 (0 errors, 0 warnings)
cd mobile && npx tsc --noEmit →  TSC_EXIT=0
```

> No se ejecutó la app en dispositivo/emulador en esta sesión: la verificación fue estática
> (lint + typecheck). Los flujos de conteo, rifa y arcade quedan pendientes de prueba manual.

---

## 2026-12-01 — Corrección de errores de lint y typecheck

**Tipo:** corrección (calidad de código)
**Motivo:** `npm run lint` y `npx tsc --noEmit` fallaban en `main` (`63bf6c1`), impidiendo usar el
typecheck como puerta de calidad y dejando falsos positivos en el diagnóstico.

### Cambios

| Archivo | Línea | Antes | Después | Por qué |
|---|---|---|---|---|
| `mobile/app/(tabs)/banco.tsx` | 367 | `<Text ...>Yoshi's House</Text>` | `<Text ...>{"Yoshi's House"}</Text>` | La regla `react/no-unescaped-entities` exige escapar apóstrofos en JSX. |
| `mobile/components/Ruleta.tsx` | 271 | `onPress={shakeEnabled ? undefined : girar}` | `onPress={() => { if (!shakeEnabled) girar(); }}` | `SmashButton.onPress` es obligatorio (`() => void`); pasar `undefined` rompía el typecheck. |

### Impacto en comportamiento

- **Ninguno funcional.** Ambas correcciones son equivalentes en ejecución:
  - El texto se sigue mostrando igual (`Yoshi's House`).
  - El botón de la ruleta sigue deshabilitado con `shakeEnabled` y ejecuta `girar()` en caso contrario.
- Se elimina el único **error** de ESLint y el único **error** de TypeScript del proyecto.

### Verificación realizada

```text
cd mobile && npm run lint   →  15 problems (0 errors, 15 warnings)
cd mobile && npx tsc --noEmit →  TSC_EXIT=0 (sin errores)
```

> Los 15 warnings restantes son preexistentes (`no-unused-vars` y `react-hooks/exhaustive-deps`) y no
> bloquean la compilación. Quedan como candidatos de limpieza futura (ver `02-REQUISITOS.md`, B-21).

---

## 2026-12-01 — Ajuste del mapa de PacMan

**Tipo:** ajuste de contenido (juego)
**Archivo:** `mobile/components/games/PacManGame.tsx`
**Cambio:** en el mapa del nivel se pasa de dos fantasmas (`G.G`) a tres (`GGG`).
**Motivo:** ajuste de dificultad del nivel.
**Verificación:** lint y typecheck sin errores asociados a este archivo.

---

## 2026-12-01 — Reglas de proyecto y agente arquitecto

**Tipo:** tooling / documentación de proceso

| Archivo | Contenido |
|---|---|
| `AGENTS.md` | Instrucciones persistentes para todos los agentes (stack, convenciones, reglas de negocio, seguridad, UX y **regla de documentar cada cambio verificado**). |
| `.opencode/agents/arquitecto-supersmash.md` | Subagente senior del proyecto: conoce `docs/`, aplica buenas prácticas, seguridad y UX/UI. |

**Motivo:** que cualquier agente (principal o subagente) implemente cambios coherentes con el
proyecto y mantenga la documentación sincronizada.
**Verificación:** OpenCode carga `AGENTS.md` automáticamente y detecta el agente en caliente.

---

## 2026-12-01 — Documentación inicial por ingeniería inversa

**Tipo:** documentación

| Documento | Contenido |
|---|---|
| `docs/README.md` | Índice y resumen ejecutivo. |
| `docs/01-SRS.md` | Especificación de requisitos (IEEE 830 adaptado). |
| `docs/02-REQUISITOS.md` | Catálogo RF/RNF/RN, trazabilidad y backlog P0–P3. |
| `docs/03-BASE-DE-DATOS.md` | ERD (Mermaid), diccionario de datos, índices y DDL. |
| `docs/04-INGENIERIA-INVERSA.md` | Arquitectura, flujos, deuda técnica y hallazgos `H-01`…`H-26`. |
| `docs/05-API.md` | Referencia completa de endpoints. |

**Motivo:** base documental para mantener y evolucionar la aplicación.
**Verificación:** contrastado contra el código fuente de `backend/src` y `mobile/` (el código es la
fuente de verdad).

---

## Plantilla para nuevas entradas

```md
## AAAA-MM-DD — Título breve

**Tipo:** funcionalidad | corrección | cambio de esquema | UX | seguridad | tooling
**Motivo:** por qué se hizo.

### Cambios
| Archivo | Qué cambió |
|---|---|

### Impacto
- ...

### Verificación
```text
comandos ejecutados y resultado real
```
```

---

_Fin del documento 06._
