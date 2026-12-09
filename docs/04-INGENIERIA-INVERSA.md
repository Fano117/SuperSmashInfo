# 04 — Ingeniería Inversa: Arquitectura y Hallazgos

**Objetivo:** describir cómo está construido el sistema, cómo fluyen los datos, qué depende de qué y
qué problemas existen, para poder modificarlo con seguridad.

---

## 1. Panorama del repositorio

```
SuperSmash_info/
├── README.md                 # visión general
├── .gitignore
├── backend/                  # API REST (Node + Express + MongoDB)
│   ├── package.json          # npm test → node:test sobre test/**/*.test.js
│   ├── README.md
│   ├── test/                 # 90 pruebas de integración + helpers (mongod temporal, invariantes)
│   └── src/
│       ├── index.js          # arranque: dotenv + conexión Mongo + app.listen
│       ├── app.js            # app Express: CORS, JSON, estáticos, /api, /health, errorHandler
│       ├── seed.js           # datos iniciales
│       ├── config/
│       │   └── database.js   # conexión Mongoose
│       ├── middleware/
│       │   ├── errorHandler.js
│       │   └── requireAuth.js    # exige Authorization: Bearer en mutaciones
│       ├── services/
│       │   ├── authService.js    # APP_PASSWORD + tokens HMAC (12 h)
│       │   ├── puntosService.js  # lectura/validación de puntos, sumas con $round, filtros de saldo
│       │   ├── respuestas.js     # errorInterno (500 genérico) y esDuplicado (E11000)
│       │   └── semanaService.js  # semana AAAA-Snn, zona del Dojo, normalización y filtro 2 semanas
│       ├── models/           # 7 modelos Mongoose
│       │   ├── index.js
│       │   ├── Usuario.js
│       │   ├── Banco.js
│       │   ├── RegistroSemanal.js
│       │   ├── Transaccion.js
│       │   ├── Apuesta.js
│       │   ├── Highscore.js
│       │   └── DojoRifa.js
│       └── routes/           # 8 grupos de rutas
│           ├── index.js
│           ├── auth.js
│           ├── usuarios.js
│           ├── conteoSemanal.js
│           ├── banco.js
│           ├── apuestas.js
│           ├── tablaGlobal.js
│           ├── highscores.js
│           └── dojoRifa.js
└── mobile/                   # App Expo + React Native + TypeScript
    ├── app.json / eas.json / tsconfig.json / package.json
    ├── app/
    │   ├── _layout.tsx       # providers + fuentes + splash
    │   ├── modal.tsx
    │   └── (tabs)/
    │       ├── _layout.tsx   # tab bar (5 tabs + tabla oculta)
    │       ├── index.tsx     # Inicio
    │       ├── conteo.tsx    # Conteo semanal (pantalla grande)
    │       ├── minijuego.tsx # Ruleta + apuestas + arcade
    │       ├── dojo.tsx      # Rifa del Dojo
    │       ├── tabla.tsx     # Tabla global (oculta del tab bar)
    │       └── banco.tsx     # Banco / deudas
    ├── components/           # UI reutilizable + juegos
    │   ├── FormularioPuntos.tsx
    │   ├── PasswordModal.tsx
    │   ├── Avatar8Bit.tsx
    │   ├── Ruleta.tsx        # ruleta de minijuegos: el ganador sale; al quedar 1 se reinicia
    │   ├── RuletaCarga.tsx   # ruleta offline de la pantalla de carga
    │   ├── HistorialApuestas.tsx # cambios por apuestas (bloque por apuesta) en el historial semanal
    │   ├── ruletaGeometria.ts # SVG/rotación compartidos por ambas ruletas
    │   ├── SmashButton.tsx / SmashCard.tsx
    │   ├── TarjetaUsuario.tsx / PointInput.tsx
    │   ├── ServerWakeScreen.tsx
    │   └── games/ (Snake, Tetris, FlappyYoshi, PacMan)
    ├── context/              # AppContext, ServerWakeContext
    ├── services/api.ts       # cliente HTTP (todos los endpoints)
    ├── utils/                # semana.ts (etiqueta lunes-domingo), dinero.ts (montos en centavos)
    ├── types/index.ts        # tipos de dominio
    ├── constants/            # theme.ts, smashTheme.ts
    └── hooks/                # color scheme / theme
```

---

## 2. Arquitectura

### 2.1 Capas

```
              ┌─────────────────────────────────────────────┐
              │ PRESENTACIÓN (app/(tabs)/*, components/*)   │
              │  - pantallas, modales, animaciones, SVG     │
              └───────────────┬─────────────────────────────┘
                              │ hooks/context
              ┌───────────────▼─────────────────────────────┐
              │ ESTADO GLOBAL (context/AppContext.tsx)      │
              │  usuarios, banco, apuestasPendientes        │
              │  refresh*()                                 │
              └───────────────┬─────────────────────────────┘
                              │
              ┌───────────────▼─────────────────────────────┐
              │ ACCESO A DATOS (services/api.ts)            │
              │  fetch() tipado, API_URL, uploads           │
              └───────────────┬─────────────────────────────┘
                              │ HTTP JSON / multipart
              ┌───────────────▼─────────────────────────────┐
              │ API REST (backend/src/routes/*)             │
              │  Express Router + validaciones inline       │
              └───────────────┬─────────────────────────────┘
                              │ Mongoose
              ┌───────────────▼─────────────────────────────┐
              │ PERSISTENCIA (backend/src/models/*, MongoDB)│
              └─────────────────────────────────────────────┘
```

### 2.2 Stack y dependencias

**Backend** (`backend/package.json`):
| Dependencia | Uso |
|---|---|
| `express` | Servidor y routers |
| `mongoose` | ODM |
| `cors` | CORS abierto (`app.use(cors())`) |
| `dotenv` | Variables de entorno |
| `multer` | Subida de fotos (disco) |
| `xlsx` | Exportación Excel |
| `express-validator` | **Instalada pero no usada** |
| `nodemon` (dev) | Auto-reload |

**Frontend** (`mobile/package.json`, selección):
| Dependencia | Uso |
|---|---|
| `expo` ~58, `expo-router` ~58 | Framework y navegación por archivos |
| `react` 19.3, `react-native` 0.88 | UI |
| `@react-navigation/*` | Tabs |
| `@react-native-async-storage/async-storage` | Cache local |
| `expo-image-picker` | Selección de foto |
| `expo-sensors` | Acelerómetro (ruleta por shake) |
| `react-native-svg` | Ruleta / gráficos |
| `expo-av`, `expo-haptics`, `expo-font` | Audio/háptica/fuentes |
| `@expo-google-fonts/press-start-2p`, `vt323` | Tipografías pixel |

### 2.3 Configuración de red

`mobile/services/api.ts`:
```ts
const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiUrl ||
  'http://localhost:3000/api';
```
`app.json` → `extra.apiUrl = "https://supersmashinfo.onrender.com/api"`.
`mobile/.env.example` → `EXPO_PUBLIC_API_URL=http://localhost:3000/api` + `PASSWORD_SECRET` (no usado).

### 2.4 Navegación (app router)

| Ruta | Pantalla | Visible en tabs |
|---|---|---|
| `(tabs)/index` | Inicio (menú, stats) | ✅ Inicio |
| `(tabs)/conteo` | Conteo semanal | ✅ Conteo |
| `(tabs)/minijuego` | Ruleta/Apuestas/Arcade | ✅ Apuestas |
| `(tabs)/dojo` | Rifa del Dojo | ✅ Dojo |
| `(tabs)/banco` | Banco/deudas | ✅ Banco |
| `(tabs)/tabla` | Tabla global | ❌ `href: null` (se llega desde Conteo) |
| `modal` | Modal genérico | — |

---

## 3. Flujos principales (secuencia)

### 3.1 Arranque de la app
```
RootLayout -> ServerWakeProvider -> AppProvider -> Stack
ServerWakeProvider: checkServerHealth(GET /usuarios) [3s]
   si ok -> isServerAwake=true
   si no -> waitForServerWake(12 intentos x 3s) con mensajes
             (mientras tanto ServerWakeScreen muestra la ruleta offline RuletaCarga:
              4 jugadores -> gira solo al tocar la pantalla -> elimina uno por giro
              -> campeón -> reinicia y espera otro toque)
AppProvider: refreshAll() -> getUsuarios + getBanco + getApuestas (Promise.all)
```

### 3.2 Guardar conteo semanal
```
FormularioPuntos.onChange -> puntosUsuarios[usuarioId] (estado local) + AsyncStorage
Guardar -> PasswordModal (contraseña) -> validar dojos/semana (cliente)
  -> POST /api/conteo-semanal/batch {semana, registros[]}
       por cada registro: guarda RegistroSemanal + Usuario.xxx += valor
  -> refreshUsuarios() + limpiar AsyncStorage + recargar ultimas 2 semanas
```

### 3.3 Editar registro histórico
```
Historial modal -> selecciona registro -> modal edición
Guardar -> PasswordModal -> PUT /api/conteo-semanal/:id
  backend: calcula diferencias, push historialModificaciones, ajusta Usuario por Δ
```

### 3.4 Pago / gasto
```
Banco: selecciona jugadores, monto, nota, (checkbox deuda)
  Pago:   POST /api/banco/pago  {usuarioId, monto, pagoDeuda}
          -> Transaccion + Banco.$inc(+monto) + (si deuda) Usuario.deuda -= monto (min 0)
  Gasto:  POST /api/banco/gasto {usuarioId, monto, descripcion}
          -> valida saldo -> Transaccion(retiro) + Banco.$inc(-monto) + Usuario.deuda += monto
```

### 3.5 Apuesta
```
Crear: POST /api/apuestas {participantes[], tipoPunto, cantidad}
  -> valida ids únicos y ≥ 2, tipo, cantidad > 0 (2 decimales)
  -> exige saldo >= cantidad de cada participante
  -> pendiente + semana (AAAA-Snn)
Resolver: POST /api/apuestas/:id/resolver {ganadorId}   (ganadorId = el elegido)
  -> reclamo atómico (pendiente + elegido ∈ participantes -> resuelta); si ya no está pendiente -> 409
  -> los demás: $inc(-cantidad) con filtro tipoPunto >= cantidad
  -> elegido:   $inc(+cantidad * (n-1))
  -> si un débito o el abono falla: rollback de los previos y vuelve a pendiente
  -> RegistroSemanal(origen:'apuesta', apuesta, rol, detalle, delta) por participante
  -> cambios[] ({usuario, delta, rol}) en la apuesta
Cancelar: DELETE /api/apuestas/:id
  -> solo pendiente (atómico); una resuelta/cancelada -> 409
```

> El elegido se llama **ganador** cuando `tipoPunto = dojos` y **perdedor** con el resto de
> categorías (los demás "se libran"); la aritmética es idéntica. El neto del elegido es
> `cantidad × (n − 1)` y cada uno de los demás pierde `cantidad`, por lo que la suma de puntos se
> conserva. Los demás flujos que tocan puntos (conteo, edición histórica, `/puntos`) usan `$inc`
> para no pisar una apuesta concurrente.

### 3.6 Rifa del Dojo
```
Local (AsyncStorage): cosas[], resultados[]
Girar -> elige cosa disponible -> asignar a jugador -> resultados + no disponible
Dojo terminado -> POST /api/dojo-rifa {nombre, resultados[]}
Ver última -> GET /api/dojo-rifa/ultima
```

---

## 4. Modelo de estado en el cliente

`AppContext` mantiene:
- `usuarios: Usuario[]` — fuente para conteo, banco, apuestas, dojo.
- `banco: Banco | null` — total del banco.
- `apuestasPendientes: Apuesta[]` — filtradas de `getApuestas()` por `estado === 'pendiente'`.
- `loading`, `error`.

Otros estados viven por pantalla (p. ej. `puntosUsuarios`, `historialSemanas`, `historialCompleto`,
`cosas`, `resultados`). El conteo en curso y la rifa se cachean en `AsyncStorage` con claves:
- `conteo_semanal_puntos`
- `dojo_cosas_lista`, `dojo_resultados`

---

## 5. Contratos de datos cliente ↔ servidor

- `mobile/types/index.ts` define `Usuario`, `Banco`, `RegistroSemanal`, `Transaccion`, `Apuesta`,
  `TipoPunto`, `AvatarId`, `ResumenUsuario`, etc.
- `mobile/services/api.ts` define además `Highscore`, `DojoRifa`, `GameType`.
- **No hay tipos compartidos** entre backend y frontend: los contratos se mantienen a mano. Cambiar un
  modelo en `backend/src/models` exige actualizar `types/index.ts` y `services/api.ts`.

---

## 6. Deuda técnica y hallazgos

### 6.1 Seguridad

| ID | Hallazgo | Evidencia | Severidad |
|----|----------|-----------|-----------|
| **H-01** | ~~Contraseña de autorización **hardcodeada** en el cliente.~~ | **Resuelto 2026-12-01**: la contraseña vive en `APP_PASSWORD` (servidor) y el cliente obtiene un token firmado vía `POST /api/auth/login` (ver `06-CAMBIOS.md`). | 🟢 Cerrado |
| **H-02** | ~~API **sin autenticación**: cualquiera con la URL puede mutar datos.~~ | **Resuelto 2026-12-01**: todas las mutaciones (`POST`/`PUT`/`DELETE`) exigen `Authorization: Bearer <token>`; solo las lecturas `GET` son públicas (ver `05-API.md`). | 🟢 Cerrado |
| **H-03** | **CORS abierto** a cualquier origen. | `app.use(cors())` en `index.js`. | 🟠 Media |
| **H-03b** | `PASSWORD_SECRET` documentada en `.env.example` pero no usada. | `mobile/.env.example`. | 🟡 Baja |

> La contraseña también está expuesta en el repositorio/commits (texto plano). Debe rotarse y
> moverse al backend.

### 6.2 Correctitud / lógica

| ID | Hallazgo | Evidencia | Impacto |
|----|----------|-----------|---------|
| **H-04** | ~~Filtro de semanas compara `String` (`semana`) con `Date`.~~ | **Resuelto 2026-12-02:** `semanaService.filtroUltimasDosSemanas()` compara etiquetas `AAAA-Snn` y añade fallback por `createdAt` para registros antiguos. `conteoSemanal.js` y `tablaGlobal.js` lo usan (ver `06-CAMBIOS.md`). | "Últimas 2 semanas" ya devuelve datos reales (antes: 0 registros). |
| **H-05** | ~~`jugadorActivo` nunca se asigna; los juegos no guardan highscores desde la pestaña.~~ | **Resuelto 2026-12-01**: `minijuego.tsx` incluye un selector "Jugador para récords" que asigna `jugadorActivo` (ver `06-CAMBIOS.md`). | RF-HSC-03 ya se dispara desde la pantalla. |
| **H-06** | ~~Puntos y deudas con read-modify-save (no atómico).~~ | **Resuelto 2026-12-05:** conteo, edición histórica, banco, apuestas y `/puntos` usan updates atómicos (*pipeline* con `$round`, filtros de saldo `$gte`, `$max` para la deuda) y compensan si un paso falla. Probado con 10–20 peticiones simultáneas en `backend/test/` (ver `07-PLAN-PRUEBAS.md`). | Ya no se pierden actualizaciones ni queda el banco negativo. Riesgo residual: sin transacciones, una caída del proceso entre pasos no se compensa. |
| **H-07** | ~~Apuestas sin validar saldo → puntos pueden quedar negativos.~~ | **Resuelto 2026-12-02:** creación y resolución validan saldo; los débitos usan `$gte` y hay rollback (ver `06-CAMBIOS.md`). | Integridad del juego; una apuesta sin saldo se rechaza sin mover puntos. |
| **H-08** | `errorHandler` global casi no se usa; cada ruta hace `try/catch` propio. | **Parcial 2026-12-05:** los 500 de conteo, apuestas, banco, highscores y rifa pasan por `services/respuestas.js` (`errorInterno`), que no expone detalles salvo en `NODE_ENV=development`. | Inconsistencia de errores (menor). |
| **H-09** | `express-validator` declarado pero sin uso. | `backend/package.json`. | Dependencia muerta; sin validación formal. |
| **H-10** | ~~Semana ISO aproximada: `Math.ceil((díasDelAño+1)/7)`.~~ | **Resuelto 2026-12-04:** la semana es **lunes a domingo contada desde el primer lunes de enero** (semana 1 = primer lunes → su domingo), en `semanaService.js` y `mobile/utils/semana.ts`. La regla anterior (bloques de 7 días desde el 1 de enero) hacía que un jueves y el miércoles siguiente cayeran en la misma etiqueta. | Las etiquetas son deterministas, coinciden en backend y cliente y siguen el calendario semanal. Las etiquetas históricas no se migran. |
| **H-11** | ~~`RegistroSemanal.semana` puede recibir `new Date()` (cast a string) si no se envía.~~ | **Resuelto 2026-12-02:** `normalizarSemana()` usa la semana actual si falta y responde **400** si el formato no es `AAAA-Snn` (ver `06-CAMBIOS.md`). | Los registros nuevos siempre tienen formato consistente. |
| **H-12** | ~~El total se calcula en backend (virtual) y **también** en cliente (`tabla.tsx`).~~ | **Resuelto 2026-12-02:** `tabla.tsx` consume `usuario.total` y solo ordena; el cálculo vive únicamente en el virtual del backend. | Ya no hay riesgo de divergencia. |
| **H-13** | `tabla-global/exportar` repite la misma columna (`ACTUAL` = `TOTAL`). | `tablaGlobal.js` líneas 74-83. | Reporte engañoso. |
| **H-14** | ~~`Banco` singleton sin `_id` fijo.~~ | **Resuelto 2026-12-05:** se crea por upsert con `_id` fijo; antes, 20 peticiones simultáneas creaban 13 bancos (T-BAN-11). | — |
| **H-15** | ~~Borrado de usuario sin cascada.~~ | **Resuelto 2026-12-02:** borrado lógico (`activo: false`) en `usuarios.js`; los listados excluyen eliminados y el historial conserva la referencia (ver `06-CAMBIOS.md`). | Ya no quedan registros huérfanos: el jugador desaparece de las listas sin romper apuestas ni historial. |
| **H-16** | ~~Fotos en disco efímero (Render).~~ | **Resuelto 2026-12-02:** la foto se guarda en MongoDB (`fotoData`/`fotoMime`, `select: false`) y se sirve en `GET /api/usuarios/:id/foto`; el disco solo se usa para fotos antiguas (ver `06-CAMBIOS.md`). | Las fotos sobreviven a los redespliegues. |
| **H-17** | `registrosemanals`, `apuestas`, `transaccions` sin índices relevantes. | **Parcial 2026-12-05:** `registrosemanals` tiene el índice único parcial `conteo_dojos_unico_por_semana` y `{ apuesta: 1 }`. | Degradación con volumen en `apuestas`/`transaccions`. |
| **H-18** | ~~No hay tests.~~ | **Resuelto 2026-12-05:** `backend/test/` con 90 pruebas de integración (`npm test`, `node:test` + `mongod` temporal). Ver `07-PLAN-PRUEBAS.md`. | — |
| **H-19** | ~~Backend no valida `avatar`.~~ | **Resuelto (verificado 2026-12-05):** `Usuario.avatar` valida contra `AVATARES`; un avatar inválido responde 400 (T-USU-12). | — |
| **H-27** | ~~Conteos simultáneos o en lote con el mismo jugador sumaban dojos varias veces en la misma semana.~~ | **Resuelto 2026-12-05:** índice único parcial + validación del lote (jugador repetido → 400) + 409 en conflicto. Antes: 2 de 10 POST simultáneos pasaban (T-CON-03) y un jugador se contaba 4 veces (T-CON-06). | Puntos inflados. |
| **H-28** | ~~La edición histórica permitía crear un segundo conteo con dojos en la semana, dejar saldo negativo y perder ediciones simultáneas.~~ | **Resuelto 2026-12-05:** control de concurrencia optimista (409) y comprobación de saldo (T-CON-08/09/10/12b). | Usuario y registro descuadrados (47 vs 11 en la prueba). |
| **H-29** | ~~`semana` aceptaba `S0` y `S01` (alias de `S1` que saltaba el bloqueo) y se calculaba con la zona horaria del servidor (UTC).~~ | **Resuelto 2026-12-05:** `normalizarSemana()` exige 1–53 y forma canónica; la semana por defecto usa `DOJO_TIMEZONE` (por defecto `America/Mexico_City`). | Un domingo por la noche en México contaba como la semana siguiente. |
| **H-30** | ~~Banco: gastos simultáneos dejaban el banco negativo (18 de 20 aceptados con 100 de saldo); transacciones huérfanas con monto o jugador inválido.~~ | **Resuelto 2026-12-05:** descuento condicional `total >= monto`, validación previa y compensación (T-BAN-04/05/08/09). | Dinero inventado. |
| **H-31** | ~~Highscores, rifa y fotos respondían 500 ante entradas inválidas o envíos simultáneos; la rifa se duplicaba con doble toque.~~ | **Resuelto 2026-12-05:** validación (400/404/413), `$max` atómico con reintento y clave de idempotencia en la rifa. | Errores opacos y datos duplicados. |
| **H-32** | ~~`POST /usuarios` aceptaba puntos desde el body y `/puntos` permitía saldo negativo.~~ | **Resuelto 2026-12-05:** lista blanca (`nombre`, `avatar`) y filtro de saldo (409). | Puntos sin registro. |
| **H-33** | ~~La build de EAS fallaba en `minifyReleaseWithR8` por `expo-av` 16 (incompatible con SDK 58 y sin uso).~~ | **Resuelto 2026-12-05:** se desinstaló `expo-av`; `expo-doctor` 20/20. | No se podía generar el APK. |
| **H-20** | ~~Validación de "un dojo por semana" solo contra las 2 semanas cargadas.~~ | **Resuelto 2026-12-04:** la regla "un conteo por semana" se mantiene, pero la semana va de **lunes a domingo desde el primer lunes de enero**, así que la etiqueta ya no agrupa dos sesiones seguidas. Se valida en cliente (`conteo.tsx`, con las 2 semanas cargadas) y en servidor (`conteoSemanal.js` → `409`), que es la fuente de verdad. | La segunda subida de la misma semana se rechaza con mensaje claro; la sesión de la semana siguiente pasa aunque esté a 6 días. |

### 6.3 UX / mantenibilidad

| ID | Hallazgo |
|----|----------|
| H-21 | Varias pantallas usan `Alert` bloqueante para feedback. |
| H-22 | Datos de "ganadores anuales" hardcodeados en `conteo.tsx`. |
| H-23 | Estilos extensos y duplicados en pantallas (varios `StyleSheet` grandes). |
| H-24 | Dos paletas (`constants/theme.ts` y `constants/smashTheme.ts`) con nombres distintos. |
| H-25 | Backend en JS y frontend en TS sin tipos compartidos. |
| H-26 | ~~`README` raíz no lista todos los endpoints (p. ej. highscores, dojo-rifa).~~ **Resuelto 2026-12-04:** el `README.md` raíz lista todos los endpoints con marca 🔒 de autenticación, y `backend/README.md` se alineó con las rutas reales. |

---

## 7. Guía rápida para modificar el sistema

### 7.1 Añadir un campo a un jugador
1. `backend/src/models/Usuario.js` → declarar campo y default.
2. `mobile/types/index.ts` → añadir a `Usuario`.
3. Pantallas que lo usen (`conteo.tsx`, `tabla.tsx`, `banco.tsx`).
4. Si afecta total → actualizar `virtual('total')` **y** `tabla.tsx`.
5. Documentar en `03-BASE-DE-DATOS.md`.

### 7.2 Añadir un endpoint
1. Crear/editar archivo en `backend/src/routes/`.
2. Montarlo en `backend/src/routes/index.js`.
3. Añadir función tipada en `mobile/services/api.ts`.
4. Documentar en `05-API.md` y trazar en `02-REQUISITOS.md`.

### 7.3 Añadir una pantalla
1. Crear archivo en `mobile/app/(tabs)/`.
2. Registrarla en `app/(tabs)/_layout.tsx` (visible u oculta con `href: null`).
3. Usar `useApp()` para datos globales y `services/api.ts` para red.

### 7.4 Cambiar la regla de puntos
1. `models/Usuario.js` → `virtual('total')`.
2. `tabla.tsx` solo muestra `usuario.total` (B-09 hecho); no recalcular en cliente.
3. Reglas en `conteoSemanal.js` / `apuestas.js` / `services/puntosService.js`.
4. Añadir o ajustar pruebas en `backend/test/` y ejecutar `npm test`.

---

## 8. Glosario de archivos críticos

| Archivo | Por qué es crítico |
|---|---|
| `backend/src/index.js` | Punto de entrada: variables de entorno, conexión a Mongo y `listen`. |
| `backend/src/app.js` | App Express: CORS, JSON, estáticos, montaje de rutas (la usan las pruebas). |
| `backend/test/` | Suite `npm test` (ver `07-PLAN-PRUEBAS.md`). |
| `backend/src/routes/index.js` | Define todos los prefijos `/api/*`. |
| `backend/src/models/Usuario.js` | Define la regla del `total` (negocio central). |
| `backend/src/routes/conteoSemanal.js` | Núcleo de la lógica de conteo y edición. |
| `backend/src/routes/banco.js` | Lógica monetaria (pagos/gastos/deuda). |
| `backend/src/routes/apuestas.js` | Transferencia de puntos. |
| `mobile/services/api.ts` | Contrato único cliente↔servidor. |
| `mobile/context/AppContext.tsx` | Estado global y refresco. |
| `mobile/components/PasswordModal.tsx` | Gate de seguridad (a migrar). |
| `mobile/app/(tabs)/conteo.tsx` | Pantalla más compleja (conteo, historial, edición). |
| `mobile/app/(tabs)/banco.tsx` | Flujos monetarios en cliente. |

---

_Fin del documento 04._
