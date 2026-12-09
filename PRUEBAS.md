# PRUEBAS — SuperSmashInfo (Dojo Smash)

Estado de las pruebas del proyecto. Separado en **verificaciones automáticas ejecutadas** y
**pruebas manuales pendientes**.

**Última actualización:** 2026-12-08
**Commit de referencia:** rama `main` (ver `git log`)
**Entorno de verificación:** Windows 11, Node.js 24.11.0, Expo SDK 58 (Expo Go en tablet Android), MongoDB 7.0.14 local temporal (puerto y `dbpath` aislados, borrado al terminar) para las pruebas de API.
**Total:** 82 pruebas manuales (PR-01…PR-82) + 7 de interfaz (T-UI-01…07) + 20 verificaciones automáticas (A-01…A-20).

---

## Leyenda

| Símbolo | Significado |
|---|---|
| ✅ | Ejecutado y en verde |
| ❌ | Ejecutado y falla |
| ⬜ | **Pendiente** (requiere dispositivo/emulador o backend vivo) |

---

## 1. Verificaciones automáticas ejecutadas

| ID | Verificación | Comando | Resultado |
|----|--------------|---------|-----------|
| A-01 | Lint del frontend | `cd mobile && npm run lint` | ❌ 83 errores **previos** (reglas de React Compiler/hooks en `RuletaCarga`, `ServerWakeScreen`, juegos, `banco.tsx:76`, `dojo.tsx:466`…); idénticos en el commit base `5e6edd4`, 0 nuevos (2026-12-05). La marca anterior "0 errores" no era correcta. |
| A-02 | Typecheck estricto (TS) | `cd mobile && npx tsc --noEmit` | ✅ sin errores |
| A-03 | Bundling real de Expo/Metro | `cd mobile && npx expo export --platform web` | ✅ 1108 módulos, 15 rutas exportadas |
| A-04 | Sintaxis del backend | `node --check` sobre `backend/src/**/*.js` | ✅ sin errores |
| A-05 | Contrato de API documentado | Revisión manual de `docs/05-API.md` vs `routes/*` | ✅ coherente |
| A-06 | **Autenticación (unit/integración)** | Express + `fetch` sobre `/auth/login` y ruta protegida de prueba | ✅ 401/200/429 correctos, token manipulado rechazado |
| A-07 | **Backend en vivo** | `npm start` + `GET /health` + login real + mutaciones sin token | ✅ Mongo conectado; login 200; `/banco/pago`, `/conteo-semanal/batch` y `/apuestas` → 401 |
| A-08 | **Mutaciones restantes (B-02)** | Backend en vivo: `POST/PUT/DELETE` de usuarios, dojo-rifa, highscores y cancelar apuesta | ✅ sin token → 401; con token → 404/400 de validación (no 401); `GET` sigue en 200 |
| A-09 | **Ruleta de la pantalla de carga** | Build web apuntando a una API inexistente + captura en navegador | ✅ 4 jugadores, eliminación por giro, campeón y reinicio; sin errores propios en consola |
| A-10 | **Integridad de apuestas** | Backend local + MongoDB real con 5 usuarios temporales y limpieza posterior | ✅ 4 × 0.5 dojos → +1.5/−0.5; doble resolución → 409 sin duplicar; mimidos → perdedor +1.5; sin saldo → 400; cancelar → 200; suma de puntos conservada |
| A-11 | **Borrado lógico de jugadores** | Backend local + MongoDB real con usuarios temporales y limpieza posterior | ✅ Deuda/apuesta pendiente → 409; eliminar → desaparece de usuarios/tabla/banco; historial conserva el nombre; conteo de eliminado → 400 sin escrituras parciales; mismo nombre reactiva con puntos a cero |
| A-12 | **Fotos persistentes** | Backend local + MongoDB real: subir/devolver/eliminar PNG y compatibilidad con foto en disco | ✅ Bytes y `Content-Type` idénticos; el listado no expone el binario; eliminar foto/usuario → 404; las fotos antiguas en `/uploads` se siguen sirviendo |
| A-13 | **Regla de semana (lunes a domingo desde el primer lunes de enero)** | `node -e` con 10 fechas límite sobre `semanaService.etiquetaSemana()` | ✅ 1 ene 2026 → `2025-S52`; 5 ene → `2026-S1`; 11 ene → `2026-S1`; 12 ene → `2026-S2`; 3 dic → `2026-S48`; 9 dic → `2026-S49`; 31 dic → `2026-S52`; 1 ene 2027 → `2026-S52`; 4 ene 2027 → `2027-S1`; 29 dic 2025 → `2025-S52`; sin desfases por DST |
| A-14 | **Apuestas, conteo y usuarios (integración)** | Script temporal con Express + `fetch` sobre las rutas reales y un `mongod` local en puerto aislado (base temporal, sin tocar producción) | ✅ dojos 4×0.5 → +1.5/−0.5 y suma conservada; 6 resoluciones simultáneas → 1×200 y 5×409; mimidos → perdedor +1.5, resto −0.5 con `rol`/`detalle` correctos; saldo gastado antes de resolver → 400, rollback y sigue pendiente; 2 y 3 jugadores; 1 jugador → 400; conteo concurrente con una resolución sin pisar `$inc`; valores no numéricos → 400 sin escribir; `PUT /usuarios/:id` ya no sobrescribe puntos; registros de apuesta no editables |
| A-16 | **Suite backend `npm test`** (2026-12-05) | `cd backend && npm test` (`node:test` + `mongod` temporal) | ✅ 90/90 en 3 ejecuciones seguidas, 0 omitidas; 10 invariantes; concurrencia ×10–20 y fallos inyectados (ver `docs/07-PLAN-PRUEBAS.md`) |
| A-17 | Typecheck tras las correcciones | `cd mobile && npx tsc --noEmit` | ✅ sin errores |
| A-18 | Bundling tras las correcciones | `npx expo export --platform web` | ✅ OK |
| A-19 | **Salud del proyecto Expo** | `npx expo-doctor` + `npx expo install --check` | ✅ 20/20; dependencias al día; `expo-av` ya no se enlaza (causa del fallo R8 en EAS) |
| A-20 | Build release Android local | `npx expo prebuild` + `gradlew assembleRelease` | ⬜ no completada: límite de 260 caracteres de ruta de Windows en CMake/ninja. Se valida en EAS (PR-79) |
| A-21 | **Suite backend tras "Préstamo Smash"** (2026-12-08) | `cd backend && npm test` | ✅ 92/92 (incluye T-BAN-16/17; invariante de deuda ignora retiros con `prestamo:false`) |
| A-22 | Typecheck y lint tras ruleta táctil, intercambio y préstamo (2026-12-08) | `npx tsc --noEmit` + `npx eslint` sobre los archivos tocados | ✅ tsc sin errores; eslint: 66 errores previos en esos archivos antes y después (0 nuevos) |
| A-15 | **Semana cliente vs. servidor** | Compilar `mobile/utils/semana.ts` con `tsc` y comparar `etiquetaSemana` contra `backend/src/services/semanaService.js` para 1.827 días (1 ene 2024 – 31 dic 2028) | ✅ 0 diferencias y 262 etiquetas distintas; `textoRangoSemana(2026-12-03)` → `30 nov – 6 dic` y `(2026-12-09)` → `7 dic – 13 dic` |

> Desde 2026-12-05 hay pruebas de integración del backend (`backend/test/`, A-16). La interfaz
> sigue requiriendo dispositivo (T-UI y PR-xx).

---

## 2. Pruebas manuales PENDIENTES

> Para ejecutarlas necesitas: backend corriendo (`cd backend && npm run dev`) con MongoDB
> accesible, y la app en un dispositivo/emulador (`cd mobile && npm start`).
> Además, `backend/.env` debe definir `APP_PASSWORD` y `AUTH_SECRET` (ver `backend/.env.example`).
> Marca cada casilla al validarla.

### 2.0 Autenticación (prioridad alta)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-47 | **Login correcto en la app** | Guardar conteo → escribir la contraseña correcta | El modal cierra, se guarda el conteo y no reaparece el error | ⬜ |
| PR-48 | **Contraseña incorrecta** | Escribir una contraseña errónea | Alerta "Contraseña incorrecta" y no se envía nada | ⬜ |
| PR-49 | **Sesión en memoria** | Autenticarse → cerrar y reabrir la app → intentar guardar | Vuelve a pedir la contraseña (el token no se persiste) | ⬜ |
| PR-50 | **Límite de intentos** | Fallar 5 veces seguidas | El siguiente intento avisa de espera (HTTP 429) | ⬜ |
| PR-51 | **Servidor sin configurar** | Arrancar el backend sin `APP_PASSWORD`/`AUTH_SECRET` | El modal avisa de configuración y la API responde 503 | ⬜ |
| PR-52 | **Resolver apuesta pide contraseña** | Elegir ganador y confirmar | Se abre el modal de autorización antes de mover puntos | ⬜ |
| PR-53 | **Crear jugador pide contraseña** | Conteo → Jugadores → Agregar jugador → Crear | Se abre el modal; tras autenticarse, el jugador se crea | ⬜ |
| PR-54 | **Eliminar jugador pide contraseña** | Jugadores → Eliminar → confirmar | Se abre el modal; sin contraseña no se borra nada | ⬜ |
| PR-55 | **Editar perfil pide contraseña** | Jugadores → Editar → Guardar | Se abre el modal antes de subir foto o cambiar avatar | ⬜ |
| PR-56 | **Guardar rifa pide contraseña** | Dojo → Dojo terminado | Se abre el modal antes de enviar la rifa | ⬜ |
| PR-57 | **Récord arcade pide contraseña** | Apuestas → Arcade → elegir jugador | Se abre el modal una vez; después el récord se guarda al terminar el juego | ⬜ |
| PR-58 | **Reutilización del token** | Autenticarse en Conteo y luego guardar una rifa | La segunda acción **no** vuelve a pedir la contraseña | ⬜ |

### 2.1 Conteo semanal (prioridad alta)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-01 | **Autoguardado del conteo** | Abrir Conteo → asignar +1 dojo a un jugador → cerrar la app por completo → reabrir → ir a Conteo | Se recupera el valor sin guardar en servidor | ⬜ |
| PR-02 | **Cache por semana** | Simular cambio de semana (modificar fecha del dispositivo) y reabrir Conteo | No se cargan puntos de otra semana | ⬜ |
| PR-03 | **Guardar lote** | Asignar puntos a 2 jugadores → Guardar → contraseña → aceptar | Registros creados, totales actualizados y cache limpia | ⬜ |
| PR-04 | **Un conteo por semana** | Guardar dojos para un jugador → intentar guardar dojos otra vez en la misma semana | Alerta "Conteo de esta semana ya registrado" con el rango de fechas; no se abre el modal de contraseña y no se envía nada | ⬜ |
| PR-05 | **Edición histórica** | Abrir historial completo → editar un registro → guardar | Totales del usuario ajustados por la diferencia y `historialModificaciones` con la entrada | ⬜ |
| PR-06 | **Lote vacío** | Pulsar Guardar sin asignar puntos | Alerta de "sin puntos" y no se envía petición | ⬜ |

### 2.2 Rifa del Dojo (prioridad alta)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-07 | **Persistencia local** | Agregar 3 cosas → cerrar la app → reabrir Dojo | Las 3 cosas siguen ahí | ⬜ |
| PR-08 | **No sobrescribir al iniciar** | Con cosas guardadas, abrir Dojo y esperar la carga | La lista no se vacía en el primer render (bug corregido) | ⬜ |
| PR-09 | **Girar y asignar** | Girar ruleta → elegir jugador | La cosa queda no disponible y aparece en resultados | ⬜ |
| PR-10 | **Guardar rifa** | Pulsar "Dojo terminado" | `POST /api/dojo-rifa` 201 y "Ver última rifa" la muestra | ⬜ |
| PR-83 | **Última rifa larga con scroll** | Guardar una rifa con ≥ 15 resultados → "Ver última rifa guardada" | La lista se desliza arriba/abajo hasta el último resultado; CERRAR siempre visible | ⬜ |
| PR-84 | **Intercambiar cosas** | Con resultados de ≥ 2 jugadores → 🔄 CAMBIAR → elegir jugador 1 y una cosa → jugador 2 y una cosa → GUARDAR | Cada cosa pasa al otro jugador, aparece con 🔄 y se muestra el aviso; GUARDAR deshabilitado hasta elegir ambas cosas | ⬜ |
| PR-85 | **Intercambio persiste y se envía** | Tras PR-84 cerrar y reabrir la app → "Dojo terminado" → "Ver última rifa" | El intercambio sigue en Resultados y la rifa guardada lo refleja | ⬜ |

### 2.3 Arcade y récords (prioridad alta — H-05)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-11 | **Selector de jugador** | Abrir pestaña Apuestas → sección ARCADE | Aparecen chips con los nombres y el texto "Elige quién juega…" | ⬜ |
| PR-12 | **Guardar récord** | Elegir jugador → jugar Snake → perder con puntuación > 0 | `POST /api/highscores` y el récord aparece en el juego al reabrir | ⬜ |
| PR-13 | **Récord solo sube** | Jugar y obtener menos puntos que el récord actual | No se sobrescribe el récord mayor | ⬜ |
| PR-14 | **Desmarcar jugador** | Tocar de nuevo el chip activo | Se deselecciona y el texto vuelve al hint | ⬜ |

### 2.4 Ruleta y acelerómetro (prioridad media)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-15 | **Giro por botón** | Pulsar "GIRAR RULETA" | Gira y selecciona un resultado | ⬜ |
| PR-16 | **Modo agitado** | Activar el switch de shake → agitar el teléfono ≥ 3 veces | La ruleta gira al dejar de agitar | ⬜ |
| PR-17 | **Sin re-suscripción** | Con shake activo, interactuar con la pantalla y volver a agitar | Sigue funcionando (no se rompe por re-render) | ⬜ |

### 2.5 Banco y deudas (prioridad alta)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-18 | **Pago de ahorro** | Banco → monto 100 → pago (sin deuda) | Banco +100 y transacción tipo `pago` | ⬜ |
| PR-19 | **Pago de deuda** | Jugador con deuda 150 → abonar 100 | Deuda 50 y banco +100 | ⬜ |
| PR-20 | **Deuda no negativa** | Abonar más que la deuda | Deuda queda en 0 (nunca negativa) | ⬜ |
| PR-21 | **Gasto simple** | Gasto de 50 con saldo suficiente y "Préstamo Smash" marcado | Banco −50 y deuda del jugador +50 | ⬜ |
| PR-22 | **Gasto con saldo insuficiente** | Gasto mayor al total del banco | Error 400 y sin cambios | ⬜ |
| PR-23 | **Gasto dividido** | Gasto con 2 jugadores seleccionados, "Préstamo Smash" marcado | El monto se divide entre ambos y cada deuda sube su parte | ⬜ |
| PR-86 | **Gasto sin préstamo** | Gasto de 50 **sin** marcar "Préstamo Smash" | Banco −50, deuda sin cambios; historial "Gasto (sin deuda)" | ⬜ |
| PR-87 | **Gasto con Préstamo Smash** | Marcar "Préstamo Smash" → gasto de 50 | Banco −50 y deuda +50; historial "Préstamo Smash"; el checklist se desmarca tras guardar | ⬜ |

### 2.6 Apuestas (prioridad media)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-24 | **Crear apuesta** | 2+ participantes, tipo, cantidad → contraseña | Apuesta creada en estado `pendiente` con la semana actual | ⬜ |
| PR-25 | **Resolver apuesta de dojos** | 4 jugadores × 0.5 dojos → elegir ganador | Ganador **+1.5**; cada perdedor **−0.5**; la suma se conserva | ⬜ |
| PR-26 | **Ganador no participante** | Forzar ganador fuera de la lista | Error 400 y apuesta sigue `pendiente`, sin mover puntos | ⬜ |
| PR-27 | **Cancelar** | Cancelar una apuesta pendiente | Estado `cancelada`; una resuelta no se puede cancelar (409) | ⬜ |
| PR-63 | **Apuesta de mimidos** | 4 jugadores × 0.5 mimidos → la interfaz debe decir "PERDEDOR" | El perdedor recibe **+1.5** mimidos; el resto **−0.5** | ⬜ |
| PR-64 | **Sin saldo** | Apostar 0.5 cuando un jugador tiene 0.4 | Aviso con el nombre y botón bloqueado; la API responde 400 sin crear | ⬜ |
| PR-65 | **Doble toque al resolver** | Tocar dos veces "Confirmar" (o dos dispositivos) | Solo un movimiento; el segundo intento responde 409 y no duplica | ⬜ |
| PR-66 | **Decimales** | Escribir `0,5` y `0.5` | Ambos se aceptan y el pozo muestra 2 decimales sin ruido | ⬜ |
| PR-67 | **Cancelación real** | Crear → cancelar → intentar resolver | La API cancela (200), no mueve puntos y la apuesta ya no se resuelve | ⬜ |
| PR-68 | **Historial separado** | Resolver una apuesta → abrir historial reciente y completo | El conteo normal va en "📋 CONTEO NORMAL"; cada apuesta aparece como bloque en "🎲 CAMBIOS POR APUESTAS" con 🏆/💀 y +/− por jugador y no se puede editar | ✅ historial reciente en dispositivo (copia local) · ⬜ historial completo |
| PR-76 | **Resultado de apuesta en pantalla** | Resolver una apuesta de mimidos desde Apuestas | La tarjeta "APUESTA RESUELTA" lista a cada jugador con 🏆/💀 y su cambio (perdedor +1.5, resto −0.5) | ⬜ |

### 2.7 Usuarios y perfil (prioridad media)| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-28 | **Crear jugador** | Nombre nuevo → crear | Aparece en Conteo y en Tabla | ⬜ |
| PR-29 | **Nombre duplicado** | Crear con nombre existente | Error 400 con mensaje | ⬜ |
| PR-30 | **Subir foto** | Elegir foto < 5 MB | Se guarda y se muestra en la app | ⬜ |
| PR-31 | **Rechazo de archivo inválido** | Subir PDF o > 5 MB | Rechazado por el servidor | ⬜ |
| PR-32 | **Eliminar foto** | Quitar foto | Vuelve al avatar 8-bit | ⬜ |
| PR-33 | **Eliminar jugador** | Confirmar eliminación | Desaparece de las listas | ⬜ |
| PR-69 | **Borrado lógico** | Eliminar un jugador sin deuda ni apuestas pendientes → abrir historial | Desaparece de usuarios/tabla/banco, pero su historial y apuestas resueltas siguen mostrando su nombre | ⬜ |
| PR-70 | **Guardas al eliminar** | Intentar eliminar con deuda o con apuesta pendiente | Alerta con el motivo (409) y el jugador sigue en la lista | ⬜ |
| PR-71 | **Reactivar nombre** | Crear un jugador con el nombre de uno eliminado | Se reactiva el mismo jugador con puntos y deuda a cero | ⬜ |
| PR-72 | **Foto persiste** | Subir una foto → reiniciar el backend (o redesplegar) → reabrir la app | La foto sigue visible (se sirve desde la base de datos) | ⬜ |
| PR-73 | **Reemplazar foto** | Subir una segunda foto al mismo jugador | Se muestra la nueva sin caché vieja (URL con `?v=`) | ⬜ |
| PR-74 | **Foto perdida** | Forzar una `fotoUrl` que no exista | El avatar 8-bit aparece en lugar de un hueco |
| PR-75 | **Exportar Excel** | Pulsar Exportar en Tabla global | Se abre/descarga el `SMASH_2025.xlsx` real del backend | ⬜ |

### 2.8 Tabla global y exportación (prioridad media)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-34 | **Ranking** | Abrir Tabla global | Orden por total desc con medallas 🥇🥈🥉 | ⬜ |
| PR-35 | **Cálculo del total** | Verificar manualmente un jugador | `dojos − pendejos − mimidos − castitontos` (chescos no cuentan) | ⬜ |
| PR-36 | **Exportar Excel** | `GET /api/tabla-global/exportar` | Descarga `SMASH_2025.xlsx` con las columnas correctas | ⬜ |

### 2.9 Sistema y conectividad (prioridad media)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-37 | **Despertar servidor** | Abrir la app con backend dormido (Render free) | Pantalla de espera y reintentos; entra al despertar | ⬜ |
| PR-38 | **Health check** | `GET /health` | `200 { status: "OK", timestamp }` | ⬜ |
| PR-39 | **Estados de error** | Backend caído → abrir pantallas | Mensajes de error y opción de reintento (no pantalla muerta) | ⬜ |

### 2.10 Easter eggs (prioridad baja)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-40 | **Tetris** | Long-press 5 s en la tubería de Conteo | Abre Tetris | ⬜ |
| PR-41 | **Snake** | Long-press 3 s en los dados de Apuestas | Abre Snake | ⬜ |
| PR-42 | **Flappy** | Long-press 2 s en los huevos del Banco | Abre Flappy Yoshi | ⬜ |
| PR-43 | **PacMan** | Tocar trofeos alternando oro/plata | Abre PacMan | ⬜ |

### 2.11 Multiplataforma (prioridad media)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-44 | **Web** | `npm run web` | Navegación y pantallas funcionan | ⬜ |
| PR-45 | **Android** | `npm run android` | App nativa operativa | ⬜ |
| PR-46 | **iOS** | `npm run ios` (macOS) | App nativa operativa | ⬜ |

### 2.12 Pantalla de carga (prioridad baja)

| ID | Prueba | Pasos | Resultado esperado | Estado |
|----|--------|-------|--------------------|--------|
| PR-59 | **Ruleta en la carga** | Abrir la app con el servidor dormido y no tocar | Aparece la ruleta con Fano, Chino, MikeyN y MikeyB **quieta** y el texto "TOCA LA PANTALLA PARA GIRAR" | ⬜ |
| PR-60 | **Giro por toque** | Tocar cualquier parte de la pantalla 3 veces (esperando a que termine cada giro) | Cada toque produce un giro que deja un nombre tachado (4 → 3 → 2 → 1); tocar durante un giro no lanza otro | ⬜ |
| PR-61 | **Campeón y reinicio** | Llegar a un solo jugador | Muestra 🏆 con el nombre y a los 2 s vuelve a los cuatro, quieta hasta otro toque | ⬜ |
| PR-62 | **Pantallas pequeñas** | Abrir en un teléfono de 5" | La ruleta, el progreso y el botón de reintento entran sin recortes | ⬜ |
| PR-77 | **Avance tras el toque (animaciones del sistema desactivadas)** | En un dispositivo con "Quitar animaciones" activo, abrir la app con el servidor dormido y tocar una vez | Tras el toque el giro llega a resultado y eliminación sin más toques | ⬜ |
| PR-78 | **Ruleta de minijuegos** | Apuestas → Ruleta (6 campos) → girar 5 veces | Cada ganador sale de la ruleta ("QUEDAN n DE 6 · YA SALIERON"); al quedar 1 se reinicia con los 6 | ✅ en dispositivo (6 campos, ciclo completo) |
| PR-79 | **Build de APK en EAS (perfil `preview`)** | `npm run verificar-deps` → `eas build -p android --profile preview` y descargar el APK | La build termina en verde (ya sin el error R8 de `expo-av`), el APK instala y abre con la API de producción sin necesitar Metro | ⬜ |
| T-UI-01 | Conteo: doble toque en Guardar | Tocar "Guardar" dos veces rápido | Un solo envío; sin 409 visible | ⬜ |
| T-UI-02 | Conteo: cambio de semana con la pantalla abierta | Abrir Conteo el domingo, guardar tras medianoche | Aviso de semana nueva antes de guardar | ⬜ |
| T-UI-03 | Banco: fallo parcial | Pagar a 3 jugadores con uno eliminado desde otro dispositivo | Solo queda seleccionado el fallido; reintentar no repite los otros pagos | ⬜ |
| T-UI-04 | Banco: monto con coma | Escribir `12,5` | Se acepta como 12.50 | ⬜ |
| T-UI-05 | Rifa: doble toque en "Dojo terminado" | Tocar dos veces | Una sola rifa en el historial | ⬜ |
| T-UI-06 | Estados de pantalla | Recorrer pestañas sin red, con lista vacía y con datos | Loading, vacío y error con reintento visibles | ⬜ |
| T-UI-07 | APK instalado | Instalar el APK de PR-79 | Abre y navega por todas las pestañas | ⬜ |
| PR-80 | **APK con semana lunes-domingo y bloqueo semanal** | Instalar el APK posterior al 2026-12-04 → Conteo → guardar dojos → repetir en la misma semana | El segundo intento se bloquea con el mensaje y el rango de fechas | ⬜ |
| PR-81 | **Cambio de semana por fecha** | Con fecha jueves 3 dic 2026 registrar la lista; cambiar la fecha del dispositivo a miércoles 9 dic y registrar otra | Ambas pasan (`2026-S48` y `2026-S49`); no aparece el bloqueo | ⬜ |
| PR-82 | **Bloqueo en servidor (409)** | `POST /api/conteo-semanal` dos veces con el mismo `usuarioId` + `semana` y `dojos > 0` | La segunda responde `409` con el mensaje de conteo semanal y no suma puntos | ⬜ |

---

## 3. Pendientes de implementación (backlog)

Estos **no son pruebas**: son cambios/mejoras aún no implementados. Detalle y criterios de aceptación
en [`docs/02-REQUISITOS.md`](./docs/02-REQUISITOS.md).

| ID | Tema | Prioridad |
|----|------|-----------|
| B-01 | ~~Mover la autenticación al backend~~ ✅ **Hecho 2026-12-01** | 🔴 P0 |
| B-02 | ~~Autorización/roles en operaciones sensibles~~ ✅ **Hecho 2026-12-01** | 🔴 P0 |
| B-03 | ~~Corregir el filtro de "últimas dos semanas" (H-04)~~ ✅ **Hecho 2026-12-02** | 🔴 P0 |
| B-04 | ~~Validar saldo en apuestas (H-07)~~ ✅ **Hecho 2026-12-02** | 🔴 P0 |
| B-05 | ~~Cascada/soft-delete al eliminar usuario (H-15)~~ ✅ **Hecho 2026-12-02** | 🔴 P0 |
| B-06 | ~~Persistir fotos fuera del disco efímero (H-16)~~ ✅ **Hecho 2026-12-02** | 🔴 P0 |
| B-08 | Operaciones atómicas con `$inc`/transacciones (H-06) — apuestas hechas, faltan conteo/banco | 🟠 P1 |
| B-09 | ~~Unificar el cálculo de `total` (H-12)~~ ✅ **Hecho 2026-12-02** | 🟠 P1 |
| B-10 | Validación de entrada con `express-validator` (H-09) | 🟠 P1 |
| B-11 | Manejo centralizado de errores (H-08) | 🟠 P1 |
| B-12 | Validar `avatar` contra catálogo (H-19) | 🟠 P1 |
| B-13 | ~~Semana correcta (H-10)~~ ✅ **Hecho 2026-12-04** (lunes a domingo desde el primer lunes de enero) | 🟠 P1 |
| B-14…B-20 | Paginación, edición de apuestas, reportes, toasts, rifa en backend, panel web | 🟡 P2 |
| B-21, B-22 | Tests unitarios y de integración | 🟢 P3 |
| B-23…B-28 | CI/CD, Docker, TypeScript en backend, helmet/rate-limit, logs, OpenAPI | 🟢 P3 |

---

## 4. Cómo registrar una prueba ejecutada

Cuando completes una prueba manual:

1. Cambia su estado de `⬜` a `✅` (o `❌` si falla).
2. Añade la fecha y el dispositivo/navegador usado.
3. Si falla, describe el paso exacto y el resultado obtenido.
4. Añade una entrada en [`docs/06-CAMBIOS.md`](./docs/06-CAMBIOS.md) si el fallo genera un cambio.

---

_Fin del documento de pruebas._
