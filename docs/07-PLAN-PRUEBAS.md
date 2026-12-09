# 07 — Plan de pruebas y verificación funcional

Plan de QA de la app (backend + móvil): matriz de riesgos, escenarios, invariantes globales,
criterios de aceptación y hallazgos corregidos. Última ejecución: **2026-12-05**.

> Estado de cada prueba manual: [`PRUEBAS.md`](../PRUEBAS.md). Cambios aplicados:
> [`06-CAMBIOS.md`](./06-CAMBIOS.md). Contrato de API: [`05-API.md`](./05-API.md).

---

## 1. Entorno

| Elemento | Valor |
|---|---|
| SO | Windows 11 |
| Node.js | 24.11.0 (`node:test`, sin dependencias nuevas) |
| MongoDB | 7.0.14 local, **instancia temporal** lanzada por la suite en un puerto libre y `dbpath` temporal; se borra al terminar |
| Base de producción | **No se toca.** La suite nunca lee `backend/.env`; usa `APP_PASSWORD`/`AUTH_SECRET` aleatorios en memoria |
| Alternativa | `TEST_MONGODB_URI` apunta a un Mongo propio (se crea y se borra `supersmash_test_<ts>_<pid>`) |

```bash
cd backend && npm test          # 90 pruebas, ~60 s
```

Estructura:

```text
backend/test/
├── helpers/db.js          # mongod temporal, syncIndexes, limpiar/cerrar
├── helpers/auth.js        # servidor en puerto 0, login, cliente con token
├── helpers/contexto.js    # before/beforeEach/after + parchear() para inyectar fallos
├── helpers/seed.js        # jugadores (con registro semilla), banco, deuda, apuestas
├── helpers/invariants.js  # 10 invariantes + fotoBase()/sinCambios()
└── conteo | apuestas | banco | highscores | usuarios | rifa .test.js
```

---

## 2. Matriz de riesgos

| ID | Flujo | Riesgo | Probabilidad | Impacto | Prueba |
|---|---|---|---|---|---|
| R-01 | Conteo | Doble toque / dos dispositivos suman dojos dos veces en la semana | Alta | Alto | T-CON-03, T-CON-06 |
| R-02 | Conteo lote | Jugador repetido en el lote duplica `$inc` | Media | Alto | T-CON-04, T-CON-05 |
| R-03 | Conteo lote | Fallo a medias deja registros sin puntos o puntos sin registro | Baja | Alto | T-CON-07a/b |
| R-04 | Edición histórica | Ediciones simultáneas pierden diferencias; saldo negativo; segundo conteo en la semana | Media | Alto | T-CON-08, T-CON-09, T-CON-12b |
| R-05 | Semana | Zona horaria del servidor (UTC) o alias `S01` saltan el bloqueo | Media | Alto | T-CON-13, T-CON-14/14b/15/16 |
| R-06 | Apuestas | Resolución doble, saldo gastado entre crear y resolver, fallo a medias | Media | Alto | T-APU-04, T-APU-05, T-APU-10a/b, T-APU-12 |
| R-07 | Apuestas | Ruido de coma flotante (`1.2999999999999998`) | Alta | Medio | T-APU-09 |
| R-08 | Banco | Gastos simultáneos dejan el banco negativo | Media | Alto | T-BAN-08 |
| R-09 | Banco | Transacciones huérfanas con monto/jugador inválido | Media | Medio | T-BAN-04, T-BAN-05, T-BAN-09, T-BAN-10 |
| R-10 | Banco | Varios documentos `Banco` | Baja | Alto | T-BAN-11 |
| R-11 | Banco (cliente) | Reparto del gasto pierde centavos; reintento reenvía pagos ya hechos | Media | Medio | T-BAN-12, T-UI-03 |
| R-12 | Highscores | Primer récord simultáneo → E11000 → 500; entradas inválidas → 500 | Media | Bajo | T-HSC-02…05 |
| R-13 | Rifa | Doble envío crea dos rifas; cosa asignada dos veces | Media | Medio | T-RIF-02b, T-RIF-03 |
| R-14 | Usuarios | Puntos inyectados en el alta; `/puntos` deja saldo negativo | Baja | Alto | T-USU-03, T-USU-05 |
| R-15 | Seguridad | Mutación sin `requireAuth` | Baja | Alto | T-CON-20, T-APU-16, T-BAN-14, T-HSC-07, T-RIF-05, T-USU-09 |
| R-16 | Build | El APK no compila en EAS | — | Bloqueante | `expo-doctor`, PR-79 |

---

## 3. Invariantes globales

Se comprueban con `comprobarInvariantes()` al final de cada prueba que escribe:

| # | Invariante |
|---|---|
| I1 | `usuario.total = dojos − pendejos − mimidos − castitontos` (`chescos` neutral). |
| I2 | Los puntos de cada jugador = Σ de sus `registrosemanals` (a 2 decimales). |
| I3 | Cada apuesta resuelta tiene un registro por participante y Σ deltas = 0. |
| I4 | Como mucho **un** conteo con `dojos > 0` por (jugador, semana). |
| I5 | Ningún punto, deuda ni banco negativo. |
| I6 | Banco = Σ pagos − Σ retiros; existe **un solo** documento; no hay transacciones huérfanas. |
| I7 | Una apuesta pendiente/cancelada no tiene movimientos. |
| I8 | Un highscore por (juego, usuario). |
| I9 | Una petición rechazada (4xx) no cambia nada (`sinCambios`, ignorando `updatedAt`/`__v`). |
| I10 | Un fallo inyectado (500) deja la base como estaba (rollback por compensación). |

---

## 4. Escenarios ejecutados

92 pruebas automáticas (30 conteo · 18 apuestas · 19 banco · 7 highscores · 6 rifa · 12 usuarios).
Las marcadas ×3 lanzan 10–20 peticiones simultáneas y se repiten tres veces.

| Área | IDs |
|---|---|
| Conteo | T-CON-01…20 (incl. 07a/b, 12b, 14b, 16b, 17b) |
| Apuestas | T-APU-01…16 (incl. 10a/b) + resolver/cancelar a la vez + jugador eliminado |
| Banco | T-BAN-01…17 (16–17: gasto con/sin "Préstamo Smash") + abonos concurrentes + fallo inyectado en gasto |
| Highscores | T-HSC-01…07 |
| Rifa | T-RIF-01…05 (incl. 02b) |
| Usuarios | T-USU-01…12 |

**Fallos inyectados:** `parchear()` sustituye un método de Mongoose (`updateOne`, `insertMany`,
`Transaccion.create`…) para que falle en un paso concreto; la prueba exige 500 y base intacta.

### Pruebas de interfaz (requieren dispositivo) — ⬜ pendientes

| ID | Prueba | Estado |
|---|---|---|
| T-UI-01 | Conteo: doble toque en "Guardar" envía una sola vez (bloqueo `guardandoRef`) | ⬜ |
| T-UI-02 | Conteo: si la semana cambia con la pantalla abierta, avisa antes de guardar | ⬜ |
| T-UI-03 | Banco: con un fallo parcial solo quedan seleccionados los jugadores fallidos (no se repiten pagos) | ⬜ |
| T-UI-04 | Banco: monto con coma (`12,5`) se acepta | ⬜ |
| T-UI-05 | Rifa: doble toque en "Dojo terminado" guarda una sola rifa | ⬜ |
| T-UI-06 | Estados loading / vacío / error con reintento en todas las pestañas | ⬜ |
| T-UI-07 | APK de EAS instala y abre (PR-79) | ⬜ |

---

## 5. Criterios de aceptación

1. `npm test` pasa 90/90 en tres ejecuciones seguidas, sin pruebas omitidas.
2. Ninguna prueba de concurrencia rompe un invariante.
3. `npx tsc --noEmit` sin errores; `npm run lint` sin errores **nuevos** respecto a la línea base.
4. `npx expo-doctor` sin problemas.
5. Todo lo que requiere dispositivo queda ⬜ en `PRUEBAS.md`.

**Resultado 2026-12-05:** 1–5 cumplidos. Lint: 83 errores **previos** (reglas de React Compiler en
`RuletaCarga`, `ServerWakeScreen`, juegos, `banco.tsx:76`, `dojo.tsx:466`…), los mismos 83 que el
commit base `5e6edd4`; 0 nuevos.

---

## 6. Hallazgos y correcciones

Formato: severidad · archivo · reproducción · real vs. esperado · causa · corrección · prueba ·
riesgo residual.

### QA-01 — Conteo duplicado en la misma semana (H-27) · 🔴 Alta
- **Archivo:** `backend/src/routes/conteoSemanal.js`.
- **Reproducción:** 10 `POST /conteo-semanal` simultáneos del mismo jugador con `dojos: 1`.
- **Real:** 2 de 10 respondían 201. Lotes solapados contaban a un jugador 4 veces. **Esperado:** uno 201 y el resto 409.
- **Causa:** "comprobar y luego insertar" sin restricción en la base; el lote no detectaba jugadores repetidos.
- **Corrección:** índice único parcial `conteo_dojos_unico_por_semana`, `insertMany` antes de sumar puntos, jugador repetido → 400, E11000 → 409.
- **Pruebas:** T-CON-03/04/05/06. **Riesgo residual:** el índice no se crea si producción ya tiene duplicados (consulta en `03-BASE-DE-DATOS.md`).

### QA-02 — Escrituras parciales en el lote · 🔴 Alta
- **Real:** un fallo a medias dejaba registros sin puntos. **Esperado:** todo o nada.
- **Corrección:** compensación (resta los puntos ya aplicados y borra los registros insertados) → 500.
- **Pruebas:** T-CON-07a/b. **Riesgo residual:** sin transacciones, una caída del proceso no se compensa.

### QA-03 — Edición histórica inconsistente (H-28) · 🔴 Alta
- **Reproducción:** 10 `PUT /conteo-semanal/:id` simultáneos.
- **Real:** usuario con 47 puntos frente a 11 del registro. Una edición podía crear un segundo conteo con dojos o dejar saldo negativo. **Esperado:** cada edición aplica su diferencia una vez.
- **Corrección:** `findOneAndUpdate` con filtro de versión (valores anteriores + tamaño del historial) → 409, comprobación de saldo y deshacer si falla.
- **Pruebas:** T-CON-08/09/10/12b.

### QA-04 — Semana mal formada y zona horaria (H-29) · 🟠 Media
- **Real:** se aceptaba `2026-S0`, y `2026-S01` saltaba el bloqueo de `2026-S1`. La semana por defecto usaba UTC: un domingo a las 20:00 en México ya era la semana siguiente.
- **Corrección:** `normalizarSemana()` (1–53, forma canónica) y `etiquetaSemanaDojo()` con `DOJO_TIMEZONE` (por defecto `America/Mexico_City`).
- **Pruebas:** T-CON-13/14/14b/15/16.

### QA-05 — Valores de conteo no válidos · 🟠 Media
- **Real:** se aceptaban negativos, objetos y conteos solo con ceros. **Esperado:** 400 sin escribir.
- **Corrección:** `leerPuntos()` (0…1000, numérico) y rechazo de todo ceros.
- **Pruebas:** T-CON-17/17b/18.

### QA-06 — Apuestas: decimales y fallos tragados · 🟠 Media
- **Real:** 0.1 + 0.2 daba `1.2999999999999998`. Un fallo al acreditar devolvía 400 y un fallo del historial devolvía 200 con los puntos movidos.
- **Corrección:** sumas con `$round` a 2 decimales y `revertirResolucion()` ante cualquier error → 500, apuesta de nuevo pendiente.
- **Pruebas:** T-APU-09/10a/10b.

### QA-07 — Banco negativo y transacciones huérfanas (H-30) · 🔴 Alta
- **Reproducción:** 20 gastos de 10 simultáneos con un banco de 100.
- **Real:** se aceptaban 18 y el banco quedaba en −80. Pagos con monto `"abc"` o jugador inexistente dejaban transacciones. **Esperado:** el banco nunca queda negativo.
- **Corrección:** descuento condicional `total >= monto`, validación antes de escribir, deuda con `$max` 0 y compensación.
- **Pruebas:** T-BAN-04/05/08/09/10.

### QA-08 — Varios bancos (H-14) · 🟠 Media
- **Real:** 20 `GET /banco` simultáneos en una base vacía creaban 13 documentos. **Corrección:** upsert con `_id` fijo. **Prueba:** T-BAN-11.

### QA-09 — Highscores 500 (H-31) · 🟡 Baja
- **Real:** el primer récord simultáneo daba E11000 → 500, y juego/usuario/puntuación inválidos → 500.
- **Corrección:** `$max` + upsert con un reintento y validaciones 400/404. **Pruebas:** T-HSC-02…05.

### QA-10 — Rifa duplicada (H-31) · 🟠 Media
- **Real:** un doble toque guardaba dos rifas y se podía asignar la misma cosa dos veces.
- **Corrección:** `clave` de idempotencia (201/200) y validación de resultados. **Pruebas:** T-RIF-02/02b/03.

### QA-11 — Usuarios: puntos desde el body y saldo negativo (H-32) · 🟠 Media
- **Corrección:** lista blanca en el alta, `/puntos` con filtro de saldo → 409, fotos 413/400 en lugar de 500.
- **Pruebas:** T-USU-03/05/11.

### QA-12 — Banco en la app: reintentos y centavos · 🟠 Media
- **Archivo:** `mobile/app/(tabs)/banco.tsx`.
- **Real:** con un fallo parcial, reintentar reenviaba los pagos que ya habían salido; `100 / 3` perdía un centavo.
- **Corrección:** `Promise.allSettled`, quedan seleccionados solo los fallidos, y `utils/dinero.ts` reparte en centavos.
- **Pruebas:** T-BAN-12 (automática), T-UI-03 ⬜.

### QA-13 — Build de EAS falla en R8 (H-33) · 🔴 Bloqueante
- **Real:** `:app:minifyReleaseWithR8` → faltan `expo.modules.core.interfaces.services.KeepAwakeManager`, `expo.modules.kotlin.types.AnyTypeProvider` y `LazyKType`, referenciadas por `expo.modules.av`.
- **Causa:** `expo-av` 16.0.8 está compilado contra una API de `expo-modules-core` que ya no existe en SDK 58 (expo-av está deprecado). No se importaba en ningún archivo.
- **Corrección:** `npm uninstall expo-av`.
- **Verificación:** `expo-modules-autolinking` ya no lo enlaza; `expo-doctor` 20/20.
- **Pendiente:** build en EAS (PR-79 ⬜). La build release local no se pudo completar en Windows por el límite de 260 caracteres de ruta en CMake/ninja (reanimated, gesture-handler), así que R8 no se probó localmente.

---

## 7. Decisiones y pendientes

- **T-BAN-03 — Abono mayor que la deuda:** **decidido el 2026-12-05:** el banco suma el
  monto completo y la deuda queda en 0; el excedente cuenta como **ahorro**. Se descartó rechazar el
  abono o cobrar solo la deuda. Queda fijado en RN-05 y cubierto por T-BAN-03.
- `PUT /usuarios/:id/puntos` no crea `RegistroSemanal`, así que rompe I2. La app no lo usa.
