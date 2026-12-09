# 01 — Especificación de Requisitos de Software (SRS)

**Proyecto:** SuperSmashInfo — Gestión de puntos "Dojo Smash"
**Versión documentada:** `1.0.0` (rama `main`)
**Fecha:** 2026-12-01
**Método:** Ingeniería inversa sobre el código fuente
**Estándar de referencia:** IEEE 830 / ISO/IEC/IEEE 29148 (adaptado)

---

## 1. Introducción

### 1.1 Propósito
Este documento especifica el comportamiento **real** del sistema SuperSmashInfo: qué hace, para
quién, bajo qué reglas y con qué restricciones. Sirve como línea base para mantenimiento,
corrección de defectos y nuevas funcionalidades.

### 1.2 Alcance
SuperSmashInfo es un sistema **de un solo grupo** ("Dojo Smash") compuesto por:

1. **Backend REST** (`backend/`) — API Express que persiste en MongoDB y sirve como fuente de verdad.
2. **App móvil** (`mobile/`) — cliente Expo/React Native que consume la API.

El sistema gestiona:

- Usuarios/jugadores con puntaje por categorías.
- Registro de conteo **semanal** de puntos.
- Tabla global de clasificación y exportación a Excel.
- Banco de ahorro común, deudas individuales, pagos y gastos.
- Apuestas entre jugadores sobre categorías de puntos (con resolución automática de saldos).
- Minijuegos arcade (Snake, Flappy Yoshi, Tetris, Pacman) con highscores.
- Rifa del Dojo (asignación aleatoria de "cosas" a jugadores).

### 1.3 Fuera de alcance (no implementado)
- Cuentas de usuario con login individual, roles y permisos por jugador (existe una **contraseña
  compartida validada en el servidor** para operaciones sensibles; no hay identidad de usuario).
- Multi-tenant (múltiples grupos/ligas).
- Notificaciones push, chat, perfiles públicos, recuperación de contraseña.
- Sincronización offline real (solo se cachea el conteo en curso en `AsyncStorage`).

### 1.4 Definiciones y acrónimos

| Término | Significado |
|---|---|
| **Dojo** | Unidad de puntaje positiva principal. |
| **Pendejo / Mimido / Castitonto** | Unidades de puntaje que **restan** al total. |
| **Chescos** | Unidad de puntaje **neutral** (no afecta el total; es una cuenta aparte). |
| **Total** | `dojos − pendejos − mimidos − castitontos` (virtual, no persistido). |
| **Semana** | Identificador `AAAA-Snn` (ej. `2026-S48`) de la semana de **lunes a domingo contada desde el primer lunes de enero**, calculado por fecha en cliente (`utils/semana.ts`) y servidor (`semanaService.js`). |
| **Banco** | Fondo común de dinero del grupo (documento único). |
| **Deuda** | Monto que un jugador debe al banco. |
| **Rifa** | Sorteo de "cosas" (tareas/premios) asignadas a jugadores. |
| **Highscore** | Mejor puntaje de un usuario en un minijuego. |

### 1.5 Referencias
- `README.md` raíz y `backend/README.md`.
- Código fuente: `backend/src/**`, `mobile/app/**`, `mobile/services/api.ts`, `mobile/types/index.ts`.

---

## 2. Descripción general del sistema

### 2.1 Perspectiva del producto
Arquitectura **cliente–servidor** en dos capas:

```
┌──────────────────────────────┐        HTTPS/JSON        ┌──────────────────────────────┐
│  App móvil (Expo / RN / TS)  │  ───────────────────▶    │  API REST (Express / Node)   │
│  - Tabs: Inicio, Conteo,     │   fetch() + FormData     │  - /api/usuarios             │
│    Apuestas, Dojo, Banco     │  ◀───────────────────    │  - /api/conteo-semanal       │
│  - Context API (AppContext)  │                          │  - /api/banco                │
│  - AsyncStorage (cache)      │                          │  - /api/apuestas             │
└──────────────────────────────┘                          │  - /api/tabla-global         │
                                                          │  - /api/highscores           │
                                                          │  - /api/dojo-rifa            │
                                                          └──────────────┬───────────────┘
                                                                         │ Mongoose
                                                                         ▼
                                                          ┌──────────────────────────────┐
                                                          │  MongoDB (base única)        │
                                                          └──────────────────────────────┘
```

### 2.2 Funciones principales (resumen)
1. CRUD de jugadores, avatares 8-bit y foto de perfil.
2. Captura y guardado por lote del conteo semanal.
3. Edición de registros históricos con auditoría (historial de modificaciones).
4. Ranking global y exportación `.xlsx`.
5. Gestión de banco: pagos (ahorro / abono a deuda) y gastos (que generan deuda solo si se marcan como "Préstamo Smash").
6. Apuestas con transferencia de puntos al ganador (dojos) o al perdedor (resto de categorías), sin duplicar puntos.
7. Minijuegos con highscores persistidos en servidor.
8. Rifa del Dojo persistida en servidor + historial local.

### 2.3 Clases de usuarios / actores

| Actor | Descripción | Cómo interactúa |
|---|---|---|
| **Organizador / Jugador** | Persona del grupo que usa la app (dispositivo compartido). | Toda la UI. Puede crear/editar/eliminar jugadores, registrar puntos, pagos, rifas. |
| **Administrador implícito** | Quien conoce la contraseña local. | Autoriza operaciones sensibles mediante el modal de contraseña. |
| **Sistema (API)** | Backend. | Valida, persiste, calcula saldos y devuelve JSON. |
| **Sistema (cliente)** | App. | Muestra el `total` que calcula el backend, calcula la semana para la UI, cachea el conteo en curso y valida reglas antes de llamar a la API. |

> **Observación:** no existen cuentas ni roles por jugador. La autorización de **todas** las
> mutaciones es una **contraseña compartida validada en el servidor** (`APP_PASSWORD`) que emite un
> token firmado de 12 h (`POST /api/auth/login`). Las lecturas `GET` siguen siendo públicas.
> Ver `04`, H-01/H-02 (resueltos) y `05-API.md`.

### 2.4 Entorno operativo
- **Backend:** Node.js ≥ 18, Express 4, Mongoose 8, MongoDB. Desplegado típicamente en Render
  (`https://supersmashinfo.onrender.com/api`). Puerto configurable (`PORT`, por defecto 3000).
- **Frontend:** Expo SDK 58, React Native 0.88, React 19, TypeScript. Android (package
  `com.fano117.supersmashinfo`), iOS y Web (`react-native-web`).
- **Almacenamiento local del cliente:** `AsyncStorage` (conteo en curso, lista/resultados de rifa).
- **Archivos subidos:** la foto de perfil se guarda en **MongoDB** (`fotoData`/`fotoMime`) y se
  sirve en `GET /api/usuarios/:id/foto`; el disco (`backend/uploads/avatars`) solo conserva fotos
  antiguas por compatibilidad (H-16 resuelto).

### 2.5 Restricciones de diseño
- Base de datos **MongoDB** (documental). No hay migraciones formales; el esquema lo define Mongoose.
- El **banco es un documento singleton** (`findOne`), no una colección de cuentas.
- Los puntos admiten **decimales** (incrementos de 0.5). Las apuestas **no** dejan saldos negativos:
  solo se apuesta con los puntos que ya tiene cada jugador.
- La **semana** es un `String` (`AAAA-Snn`) con **semanas de lunes a domingo contadas desde el primer
  lunes de enero**: la semana 1 va del primer lunes del año a su domingo; los días anteriores a ese
  lunes pertenecen a la última semana del año anterior (`2026-01-01` → `2025-S52`). Se calcula por la
  fecha en backend (`semanaService.js`) y cliente (`mobile/utils/semana.ts`) con días UTC, así que dos
  sesiones seguidas (jueves y el miércoles siguiente) caen siempre en semanas distintas. Las etiquetas
  históricas anteriores al 2026-12-04 conservan su valor (H-10).
- Las fotos de perfil se guardan en **MongoDB** y se sirven por API (el disco de Render es efímero).

### 2.6 Suposiciones y dependencias
- El grupo es pequeño (semilla: 4 jugadores; UI soporta N).
- Un único banco global y un único grupo.
- La semana usa **lunes a domingo contados desde el primer lunes de enero** (`AAAA-Snn`), no ISO-8601;
  se calcula igual en backend y cliente con días de calendario UTC.
- El endpoint de "últimas dos semanas" usa las etiquetas `AAAA-Snn` (H-04 resuelto).

### 2.7 Problemas conocidos a considerar al cambiar el sistema
| ID | Problema | Impacto |
|----|----------|---------|
| H-04 | `GET /conteo-semanal/ultimas-dos-semanas` compara `semana` (String) con una `Date`. | El filtro suele devolver vacío → historial "reciente" y validación de dojos pueden fallar. |
| H-05 | Autoguardado de highscores: `jugadorActivo` nunca se asigna en `minijuego.tsx`. | Los highscores no se guardan desde la pantalla de minijuego. |
| H-06 | Actualizaciones de puntos no atómicas (read-modify-save). | Condiciones de carrera con usos concurrentes. |

_(Lista completa en `04 — Ingeniería Inversa`, §6.)_

---

## 3. Requisitos funcionales

> Convención: **RF-XXX-nn** = Requisito Funcional. Cada uno incluye entradas, comportamiento y
> criterio de aceptación resumido. La trazabilidad al código está en `02 — Requisitos`.

### 3.1 Gestión de usuarios (RF-USU)

- **RF-USU-01 — Listar jugadores.**
  El sistema muestra los jugadores **activos** ordenados alfabéticamente (los eliminados se ocultan).
  _Aceptación:_ `GET /api/usuarios` devuelve el arreglo ordenado por `nombre` sin los eliminados.

- **RF-USU-02 — Crear jugador.**
  Permite crear un jugador con nombre (obligatorio, único), avatar 8-bit y contadores en 0.
  El nombre se normaliza a mayúsculas en el cliente. Si el nombre pertenece a un jugador eliminado,
  se **reactiva** con los puntos a cero en lugar de fallar.
  _Aceptación:_ `POST /api/usuarios` responde `201`; nombre duplicado de un jugador activo → `400`.

- **RF-USU-03 — Editar perfil (avatar y foto).**
  Permite elegir un avatar 8-bit (18 opciones) o subir una foto (jpeg/jpg/png/gif/webp, ≤ 5 MB).
  La foto se guarda en la base de datos y se sirve por `GET /api/usuarios/:id/foto`, de modo que
  sobrevive a los redespliegues (el disco del servidor es efímero).
  _Aceptación:_ `POST /api/usuarios/:id/foto` guarda la imagen y actualiza `fotoUrl`; la anterior se descarta.

- **RF-USU-04 — Eliminar jugador.**
  El borrado es **lógico** (`activo: false`): el jugador desaparece de las listas y se libera su foto, pero
  su historial semanal y las apuestas resueltas en las que participó se conservan y siguen mostrando su
  nombre. No se puede eliminar si tiene deuda pendiente o apuestas pendientes.
  _Aceptación:_ `DELETE /api/usuarios/:id` → `200`; con deuda/apuestas pendientes → `409`; ya eliminado → `409`.

- **RF-USU-05 — Ajustar puntos (delta).**
  Suma deltas a las categorías de un jugador. _Aceptación:_ `PUT /api/usuarios/:id/puntos` aplica un
  `$inc` atómico a cada campo enviado (valores numéricos; si no, `400`). `PUT /api/usuarios/:id` solo
  cambia `nombre` y `avatar`: nunca sobrescribe puntos.

- **RF-USU-06 — Historial de un jugador.**
  Devuelve los últimos 10 registros semanales del jugador.
  _Aceptación:_ `GET /api/usuarios/:id/historial` ordenado por `semana` desc.

- **RF-USU-07 — Eliminar foto de perfil.**
  _Aceptación:_ `DELETE /api/usuarios/:id/foto` borra el binario (y el archivo antiguo si existía) y
  deja `fotoUrl = null`.

### 3.2 Conteo semanal (RF-CON)

- **RF-CON-01 — Capturar puntos por jugador.**
  La pantalla de conteo muestra un formulario por jugador con `−1 / −.5 / valor / +.5 / +1`
  por categoría y edición manual del valor.
  _Aceptación:_ los cambios se reflejan en el estado local y se cachean en `AsyncStorage`.

- **RF-CON-02 — Semana automática.**
  La semana se calcula al abrir la pantalla como `AAAA-Snn`.
  _Aceptación:_ el encabezado muestra la semana actual.

- **RF-CON-03 — Guardar conteo por lote.**
  Envía únicamente jugadores con algún valor distinto de 0.
  _Aceptación:_ `POST /api/conteo-semanal/batch` con `{ semana, registros[] }`; cada registro actualiza
  el `RegistroSemanal` y los totales del `Usuario`.

- **RF-CON-04 — Autorización para guardar.**
  Antes de guardar, exige contraseña (modal) que se **valida en el servidor**; el backend devuelve un
  token de sesión que autoriza la petición.
  _Aceptación:_ sin contraseña correcta no se obtiene token y la petición responde `401`.

- **RF-CON-05 — Un conteo por semana.**
  No se registra `dojos > 0` dos veces para el mismo jugador en la misma semana (lunes a domingo,
  contada desde el primer lunes de enero). La semana se detecta por la fecha, así que el smash puede
  caer martes, miércoles o jueves sin bloquear la sesión siguiente.
  _Aceptación:_ el segundo intento se rechaza con un mensaje que invita a editar el registro
  existente (cliente) y el servidor responde `409`.

- **RF-CON-06 — Historial reciente (2 semanas).**
  Muestra los registros de las últimas dos semanas agrupados por semana.
  _Aceptación:_ `GET /api/conteo-semanal/ultimas-dos-semanas`.

- **RF-CON-07 — Historial completo.**
  Muestra el historial completo agrupado por semana, expandible.
  _Aceptación:_ `GET /api/conteo-semanal/historial` → `[{ semana, registros[] }]`.

- **RF-CON-08 — Editar registro semanal con auditoría.**
  Permite editar valores de un registro histórico y guarda un historial de cambios
  (`historialModificaciones` con valores anteriores/nuevos y fecha). Ajusta los totales del usuario
  por la diferencia.
  _Aceptación:_ `PUT /api/conteo-semanal/:id`; el usuario refleja `Δ` exacto; el registro guarda una entrada de historial.

- **RF-CON-09 — Registro individual.**
  Permite registrar un solo conteo. _Aceptación:_ `POST /api/conteo-semanal`.

- **RF-CON-10 — Ganadores anuales (informativo).**
  Muestra un modal con ganadores por año y categoría (datos estáticos en el cliente para 2024 y 2025).

### 3.3 Tabla global y exportación (RF-TAB)

- **RF-TAB-01 — Ranking global.**
  Muestra a todos los jugadores ordenados por `total` descendente con medallas 🥇🥈🥉.
  _Aceptación:_ `GET /api/tabla-global` + orden por `total` en cliente.

- **RF-TAB-02 — Resumen por usuario.**
  Devuelve totales históricos y la suma de las últimas dos semanas por usuario.
  _Aceptación:_ `GET /api/tabla-global/resumen`.

- **RF-TAB-03 — Exportar a Excel.**
  Genera un libro `.xlsx` (`SMASH_2025.xlsx`) con columnas por categoría y totales.
  _Aceptación:_ `GET /api/tabla-global/exportar` responde el binario con cabeceras de descarga.

### 3.4 Banco y deudas (RF-BAN)

- **RF-BAN-01 — Consultar banco.**
  Muestra el total acumulado; si no existe, lo crea en 0.
  _Aceptación:_ `GET /api/banco`.

- **RF-BAN-02 — Registrar pago de ahorro.**
  Suma un monto al banco y crea una transacción tipo `pago`.
  _Aceptación:_ `POST /api/banco/pago` con `pagoDeuda=false`; `banco.total += monto`.

- **RF-BAN-03 — Registrar pago de deuda.**
  Suma al banco y **reduce** la deuda del jugador (nunca por debajo de 0).
  _Aceptación:_ `pagoDeuda=true`; `usuario.deuda = max(0, deuda − monto)`.

- **RF-BAN-04 — Registrar gasto (retiro).**
  Requiere usuario, monto > 0 y descripción. Descuenta del banco (si hay saldo). Solo si se marca el
  checklist **"Préstamo Smash"** el monto se **suma a la deuda** del jugador; sin marcar es un gasto del
  grupo que no se devuelve. Si varios jugadores, el monto se divide entre ellos en el cliente.
  _Aceptación:_ `POST /api/banco/gasto` con `prestamo: true|false` (ausente = `true`, compatibilidad);
  saldo insuficiente → `400`; el historial distingue "Préstamo Smash" de "Gasto (sin deuda)".

- **RF-BAN-05 — Historial de transacciones.**
  Muestra las últimas 50 transacciones con datos del usuario.
  _Aceptación:_ `GET /api/banco/historial`.

- **RF-BAN-06 — Deudas por jugador.**
  Lista `nombre` y `deuda` de cada jugador. _Aceptación:_ `GET /api/banco/usuarios`.

- **RF-BAN-07 — Autorización de operaciones monetarias.**
  Pagos y gastos exigen contraseña validada por el servidor; el backend rechaza la petición sin token.
  _Aceptación:_ sin contraseña válida la API responde `401` y no hay cambios.

### 3.5 Apuestas (RF-APU)

- **RF-APU-01 — Crear apuesta.**
  Requiere ≥ 2 participantes (sin repetir), un `tipoPunto` válido y una `cantidad` > 0. Todos los
  participantes deben tener al menos `cantidad` del tipo apostado. Se crea en estado `pendiente` y se
  guarda la semana en curso.
  _Aceptación:_ `POST /api/apuestas` → `201`; si falta saldo o hay datos inválidos → `400`.

- **RF-APU-02 — Resolver apuesta.**
  La apuesta está abierta a 2, 3, 4 o más jugadores. El elegido debe ser participante. Con `dojos` es
  el **ganador**; con `pendejos`, `mimidos`, `castitontos` o `chescos` es el **perdedor** (la app lo
  etiqueta "PERDEDOR"). En ambos casos el elegido recibe `cantidad × (n − 1)` y cada uno de los demás
  pierde `cantidad` del mismo punto (ej. 4 × 0.5 → +1.5 y 3 × −0.5). Los puntos nunca se crean ni se
  destruyen: la suma de movimientos es `0`. Solo se juega con puntos existentes: nadie queda en
  negativo. La resolución es atómica: dobles envíos no duplican puntos y, si algo falla (saldo
  insuficiente, error de base de datos), se revierte todo y la apuesta sigue pendiente.
  _Aceptación:_ `POST /api/apuestas/:id/resolver` → `200`; segunda resolución → `409`.

- **RF-APU-03 — Cancelar apuesta.**
  Solo se puede cancelar una apuesta `pendiente`; no mueve puntos. Una resuelta o ya cancelada no se
  puede cancelar. _Aceptación:_ `DELETE /api/apuestas/:id` → `200`; si no está pendiente → `409`.

- **RF-APU-04 — Historial de apuestas.**
  Lista apuestas resueltas (últimas 20). Cada resolución deja un movimiento por participante en el
  historial semanal con `origen: "apuesta"`, `rol`, `detalle` y el delta aplicado, separado del conteo
  normal. En la app, el historial de semanas muestra por separado **📋 CONTEO NORMAL** y **🎲 CAMBIOS
  POR APUESTAS** (un bloque por apuesta, con 🏆/💀 y el cambio de cada jugador); los cambios de apuestas
  ya están incluidos en los totales y no se pueden editar.
  _Aceptación:_ `GET /api/apuestas/historial` y `GET /api/conteo-semanal/ultimas-dos-semanas`.

- **RF-APU-05 — Ruleta de selección.**
  La ruleta opera en dos modos: `numeros` (2–10 campos) o `integrantes` (nombres de jugadores). Cada
  giro anuncia el resultado y **lo saca de la ruleta**; cuando queda una sola opción la ruleta se
  reinicia con todas. La pantalla muestra cuántas quedan y quiénes ya salieron.
  _Aceptación:_ con 6 campos, tras 5 giros la ruleta vuelve a tener los 6; ninguna opción sale dos
  veces dentro de un mismo ciclo.

- **RF-APU-06 — Autorización para crear y resolver apuestas.**
  Crear y resolver una apuesta exige contraseña validada por el servidor.
  _Aceptación:_ sin token válido, `POST /api/apuestas` y `POST /api/apuestas/:id/resolver` responden `401`.

### 3.6 Minijuegos y highscores (RF-HSC)

- **RF-HSC-01 — Jugar minijuegos.**
  Disponibles: `flappy-yoshi`, `snake`, `tetris`, `pacman` (modales arcade).
  _Aceptación:_ cada juego abre y es jugable.

- **RF-HSC-02 — Consultar highscore global.**
  Al abrir un juego se muestra el récord global. _Aceptación:_ `GET /api/highscores/:juego/global`.

- **RF-HSC-03 — Guardar/actualizar highscore.**
  Solo se actualiza si la nueva puntuación es mayor; hay un registro por usuario y juego.
  _Aceptación:_ `POST /api/highscores`; `(juego, usuario)` es único.

- **RF-HSC-04 — Top 10 por juego.**
  _Aceptación:_ `GET /api/highscores/:juego` → hasta 10, descendente.

- **RF-HSC-05 — Highscore por usuario.**
  _Aceptación:_ `GET /api/highscores/:juego/usuario/:usuarioId`.

- **RF-HSC-06 — Resumen de récords.**
  Top global de cada juego. _Aceptación:_ `GET /api/highscores`.

> **Nota:** el juego recibe `usuarioId` desde `minijuego.tsx`. Desde 2026-12-01 la pantalla incluye un
> selector de jugador que asigna `jugadorActivo`, por lo que RF-HSC-03 sí se dispara (H-05 resuelto).

### 3.7 Rifa del Dojo (RF-RIF)

- **RF-RIF-01 — Gestionar lista de cosas.**
  Agregar (máx. 30), editar y eliminar "cosas". Persistido localmente en `AsyncStorage`.
  _Aceptación:_ la lista sobrevive al reiniciar la app.

- **RF-RIF-02 — Girar ruleta y asignar.**
  Al girar, se elige una cosa disponible; se pregunta a qué jugador asignarla; la cosa queda no
  disponible y se añade a resultados.
  _Aceptación:_ resultados y disponibilidad se actualizan y persisten localmente.

- **RF-RIF-03 — Guardar rifa terminada.**
  Envía los resultados al servidor. _Aceptación:_ `POST /api/dojo-rifa` con `{ nombre, resultados[] }`.

- **RF-RIF-04 — Ver última rifa guardada.**
  _Aceptación:_ `GET /api/dojo-rifa/ultima`; la lista del modal se desplaza arriba/abajo aunque sea más
  alta que la pantalla (el botón CERRAR queda fijo abajo).

- **RF-RIF-05 — Historial de rifas.**
  _Aceptación:_ `GET /api/dojo-rifa` → últimas 10.

- **RF-RIF-06 — Eliminar rifa.**
  _Aceptación:_ `DELETE /api/dojo-rifa/:id`.

- **RF-RIF-07 — Reiniciar / limpiar.**
  Reiniciar pone todas las cosas disponibles; limpiar borra resultados (local).

- **RF-RIF-08 — Intercambiar cosas entre jugadores.**
  En **Resultados**, el botón **🔄 CAMBIAR** (visible con ≥ 2 jugadores con cosas) abre un panel: se
  elige el jugador que da y una de sus cosas, luego el otro jugador y una de las suyas; **GUARDAR**
  intercambia ambas cosas en la lista de resultados (local, persistida en `AsyncStorage`). Las cosas
  intercambiadas se marcan con 🔄 y se muestra un aviso en pantalla.
  _Aceptación:_ tras guardar, cada cosa aparece con el otro jugador; al pulsar "Dojo terminado" se
  envían los resultados ya intercambiados (con clave nueva, aunque la rifa previa ya se hubiera guardado).

### 3.8 Sistema y conectividad (RF-SIS)

- **RF-SIS-01 — Health check.**
  `GET /health` responde `{ status: 'OK', timestamp }`.

- **RF-SIS-02 — Despertar servidor.**
  Al iniciar, la app verifica el backend con reintentos (~12 × 3 s) y muestra una pantalla de
  "despertando" mientras tanto (útil con hosts gratuitos).

- **RF-SIS-03 — Servir avatares.**
  El backend sirve la foto de perfil desde MongoDB en `GET /api/usuarios/:id/foto`; además mantiene
  los estáticos en `/uploads` para las fotos antiguas (H-16 resuelto).

- **RF-SIS-04 — Tema 8-bit.**
  La interfaz usa paleta retro, fuentes `Press Start 2P` y `VT323`, y componentes tipo arcade.

- **RF-SIS-05 — Easter eggs.**
  Gestos ocultos abren minijuegos: long-press 5 s en tubería de Conteo → Tetris; long-press 3 s en
  dados de Apuestas → Snake; long-press 2 s en huevos del Banco → Flappy; secuencia alternada en
  trofeos de Tabla → Pacman.

- **RF-SIS-06 — Ruleta offline en la pantalla de carga.**
  Mientras la app despierta el servidor muestra una ruleta decorativa que funciona sin red. Siempre
  usa los cuatro jugadores predeterminados (**Fano, Chino, MikeyN, MikeyB**, fijos en el código); cada
  giro elimina al elegido y, cuando queda uno, se corona como campeón y el ciclo se reinicia con los
  cuatro. **Solo gira cuando el usuario toca la pantalla** (cualquier punto de la pantalla de carga;
  los toques durante un giro se ignoran); mientras espera muestra "TOCA LA PANTALLA PARA GIRAR". Tras
  cada toque, el resultado y la eliminación avanzan por temporizadores (no por el aviso de fin de
  animación nativa).
  _Aceptación:_ sin tocar, la ruleta queda quieta; cada toque produce un giro que descarta a un
  jugador; al quedar uno muestra al campeón y vuelve a los cuatro esperando otro toque, sin consumir la API.

### 3.9 Autenticación de operaciones sensibles (RF-AUT)

- **RF-AUT-01 — Iniciar sesión con contraseña.**
  El sistema valida la contraseña compartida contra el servidor y devuelve un token firmado.
  _Aceptación:_ `POST /api/auth/login` responde `200 { token, expiresAt }` con la contraseña correcta
  y `401` con la incorrecta. La contraseña no existe en el código del cliente.

- **RF-AUT-02 — Token temporal.**
  El token caduca a las 12 horas y el cliente lo mantiene solo en memoria.
  _Aceptación:_ tras reiniciar la app se vuelve a pedir la contraseña; un token caducado produce `401`.

- **RF-AUT-03 — Protección de mutaciones sensibles.**
  Todas las mutaciones (`conteo`, banco, apuestas, usuarios, fotos, rifa del Dojo y highscores)
  exigen `Authorization: Bearer <token>`.
  _Aceptación:_ sin token válido responden `401` y no modifican datos; solo los `GET` son públicos.

- **RF-AUT-04 — Límite de intentos.**
  El servidor limita a 5 fallos por IP cada 15 minutos.
  _Aceptación:_ el intento 6 responde `429` con el tiempo restante.

---

## 4. Requisitos no funcionales (RNF)

| ID | Categoría | Requisito |
|----|-----------|-----------|
| **RNF-01** | Rendimiento | La carga inicial debe completarse en < 2 s con el servidor despierto; la app debe tolerar cold-start del hosting con reintentos (hasta ~36 s). |
| **RNF-02** | Seguridad | Las operaciones sensibles (guardar conteo, pagos, gastos, apuestas) deben requerir contraseña validada en el servidor y token firmado. *(Implementado 2026-12-01: `APP_PASSWORD` + `AUTH_SECRET` → `POST /api/auth/login`.)* |
| **RNF-03** | Seguridad | Las imágenes aceptadas deben limitarse a tipos y tamaño (≤ 5 MB) en servidor. |
| **RNF-04** | Integridad | Los saldos del banco y las deudas no deben quedar en estados inválidos; la deuda no puede ser negativa tras un abono. |
| **RNF-05** | Trazabilidad | Toda edición de un registro semanal debe quedar auditada con valores previos y nuevos. |
| **RNF-06** | Usabilidad | Interfaz táctil, tema retro coherente, textos en español, feedback mediante `Alert`. |
| **RNF-07** | Compatibilidad | Debe ejecutarse en Android, iOS y Web (Expo managed). |
| **RNF-08** | Mantenibilidad | El frontend es TypeScript; el backend es JavaScript CommonJS. |
| **RNF-09** | Disponibilidad | Tolerar el arranque en frío de hosts gratuitos (Render) con pantalla de espera. |
| **RNF-10** | Portabilidad | Backend configurable por variables de entorno (`PORT`, `MONGODB_URI`, `NODE_ENV`). |
| **RNF-11** | Escalabilidad | (Limitada) Un único banco y grupo; sin paginación en varios endpoints. |
| **RNF-12** | Localización | Formatos de fecha `es-MX`; nombres a mayúsculas. |

---

## 5. Reglas de negocio (RN)

- **RN-01 — Cálculo del total:** `total = dojos − pendejos − mimidos − castitontos`. `chescos` **no**
  afecta el total. (Fuente de verdad: virtual `Usuario.total` del backend; `tabla.tsx` solo lo muestra y ordena.)
- **RN-02 — Un conteo por semana:** un jugador no puede registrar `dojos > 0` dos veces en la misma
  semana (lunes a domingo, contada desde el primer lunes de enero). La semana se detecta **por la
  fecha**, no contando 7 días exactos entre sesiones.
- **RN-03 — Semana:** identificador `AAAA-Snn` con semanas de lunes a domingo desde el primer lunes de
  enero, calculado por la fecha en cliente (`utils/semana.ts`) y servidor (`semanaService.js`).
- **RN-04 — Apuestas:** el ganador recibe `cantidad × nºPerdedores`; cada perdedor pierde `cantidad`.
  Se valida saldo suficiente: nadie queda en negativo.
- **RN-05 — Pago de deuda:** reduce la deuda del jugador (mínimo 0) y aumenta el banco por el monto
  completo; si el abono supera la deuda, el excedente cuenta como ahorro.
- **RN-06 — Gasto:** reduce el banco (si hay saldo); aumenta la deuda del jugador **solo si es
  "Préstamo Smash"** (`prestamo: true`). Con varios jugadores el monto se divide a partes iguales.
- **RN-07 — Highscore:** solo se actualiza si la nueva puntuación es estrictamente mayor.
- **RN-08 — Rifa:** una cosa asignada deja de estar disponible hasta reiniciar la rifa.
- **RN-09 — Conteo por lote:** solo se envían jugadores con algún valor ≠ 0.
- **RN-10 — Edición histórica:** al editar un registro se ajusta el total del usuario por la diferencia.

---

## 6. Casos de uso principales

`Actor (Sistema)` — notación resumida.

### CU-01 — Registrar conteo semanal
1. El organizador abre **Conteo**.
2. Ajusta puntos por jugador y categoría.
3. Pulsa **Guardar** → se solicita contraseña.
4. El sistema rechaza el envío si algún jugador ya tiene dojos en la semana actual.
5. El sistema envía el lote y actualiza totales; limpia el cache local.
6. Se muestran los registros guardados.

**Alternos:** contraseña incorrecta (no envía); conteo de la semana ya registrado (alerta y aborta: hay que editar el registro); sin puntos (alerta).

### CU-02 — Editar un registro histórico
1. Abre historial completo, expande una semana y elige un registro.
2. Modifica valores y confirma con contraseña.
3. El sistema guarda auditoría, ajusta totales y refresca el historial.

### CU-03 — Registrar pago / gasto
1. En **Banco**, selecciona jugador(es), monto y nota; opcional "pago de deuda".
2. Confirma con contraseña.
3. Para gasto: se valida saldo, se divide si hay varios jugadores y se descuenta; si "Préstamo Smash"
   está marcado, además se suma a la deuda de cada jugador.
4. Se refresca banco, jugadores e historial.

### CU-04 — Resolver apuesta
1. En **Apuestas**, elige ≥ 2 participantes, tipo de punto y cantidad. La pantalla muestra el pozo y
   avisa si alguien no tiene saldo; confirma con contraseña.
2. Selecciona al **ganador** (dojos) o al **perdedor** (mimidos/pendejos/castitontos/chescos) y confirma.
3. El sistema valida saldos, transfiere los puntos una sola vez, marca la apuesta como resuelta y
   registra los movimientos en el historial semanal como apuestas.

### CU-05 — Guardar una rifa
1. En **Dojo**, agrega cosas y gira la ruleta; asigna cada resultado a un jugador.
2. Pulsa **Dojo terminado** → confirmación.
3. El sistema envía la rifa al servidor y permite verla después.

### CU-06 — Ver ranking y exportar
1. Accede a **Tabla global**.
2. El sistema ordena por total y muestra medallas.
3. Opcional: exportar Excel (vía backend).

---

## 7. Criterios de aceptación globales (MVP actual)

| # | Criterio | Estado |
|---|----------|--------|
| 1 | CRUD de jugadores operativo | ✅ |
| 2 | Conteo semanal por lote con autorización | ✅ (contraseña en cliente) |
| 3 | Edición histórica con auditoría y ajuste de totales | ✅ |
| 4 | Ranking global + exportación XLSX | ✅ |
| 5 | Banco: pagos, abonos y gastos con deuda | ✅ |
| 6 | Apuestas con transferencia de puntos y validación de saldo | ✅ (2026-12-02; sin duplicados) |
| 7 | Minijuegos + highscores | ✅ (selector de jugador en Arcade; H-05 resuelto) |
| 8 | Rifa del dojo persistida | ✅ |
| 9 | Filtro "últimas dos semanas" | ✅ (H-04 resuelto 2026-12-02) |
| 10 | Despertar servidor con reintentos | ✅ |

---

## 8. Matriz de riesgos de alto nivel

| Riesgo | Probabilidad | Impacto | Mitigación sugerida |
|--------|-------------|---------|---------------------|
| Contraseña embebida accesible (H-01) | Alta | Alta | ~~Mover auth al backend~~ (resuelto 2026-12-01). |
| Filtro de semanas roto (H-04) | Alta | Media | ~~Guardar `semana` como fecha o normalizar comparación~~ (resuelto 2026-12-02). |
| Saldos negativos por apuestas | Media | Media | ~~Validar saldo antes de resolver~~ (resuelto 2026-12-02). |
| Pérdida de fotos en redespliegue | Alta | Media | ~~Usar almacenamiento externo (S3/Cloudinary)~~ (resuelto 2026-12-02: binario en MongoDB). |
| Condiciones de carrera en puntos | Media | Media | `$inc` + validación atómica en apuestas (2026-12-02); queda `conteoSemanal`/`banco`. |

*(Detalle completo en `04 — Ingeniería Inversa`.)*

---

_Fin del documento 01._
