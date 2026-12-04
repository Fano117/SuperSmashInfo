# 05 — Referencia de la API REST

**Base URL local:** `http://localhost:3000`
**Prefijo API:** `/api`
**Producción observada:** `https://supersmashinfo.onrender.com/api`
**Formato:** JSON (`application/json`), salvo subida de fotos (`multipart/form-data`) y exportación Excel.

> No existe autenticación de usuarios finales: **no hay cuentas ni sesiones de jugador**. Lo que sí
> existe es una **autorización por contraseña compartida** para las operaciones sensibles, validada
> **en el servidor** (ver `04`, H-01 resuelto). Las rutas de lectura siguen siendo públicas.
> Errores típicos devuelven `{ "message": "..." }` o `{ "error": "..." }` según el router.

---

## 0. Autenticación — `/api/auth`

Operaciones que **requieren** `Authorization: Bearer <token>`:

| Método | Ruta |
|---|---|
| `POST` | `/api/conteo-semanal` |
| `POST` | `/api/conteo-semanal/batch` |
| `PUT` | `/api/conteo-semanal/:id` |
| `POST` | `/api/banco/pago` |
| `POST` | `/api/banco/gasto` |
| `POST` | `/api/apuestas` |
| `POST` | `/api/apuestas/:id/resolver` |
| `POST` | `/api/usuarios` |
| `PUT` | `/api/usuarios/:id` |
| `PUT` | `/api/usuarios/:id/puntos` |
| `DELETE` | `/api/usuarios/:id` |
| `POST` | `/api/usuarios/:id/foto` |
| `DELETE` | `/api/usuarios/:id/foto` |
| `POST` | `/api/dojo-rifa` |
| `DELETE` | `/api/dojo-rifa/:id` |
| `POST` | `/api/highscores` |
| `DELETE` | `/api/apuestas/:id` |

Las lecturas (`GET`) siguen siendo públicas. Esta tabla es la **fuente de verdad** de las rutas
protegidas; las secciones de cada endpoint no repiten el candado.

El token se obtiene con `POST /api/auth/login` y caduca a las **12 horas**. El cliente lo guarda solo
en memoria: al reiniciar la app se vuelve a pedir la contraseña.

### `POST /api/auth/login`
**Body**
```json
{ "password": "********" }
```
**200**
```json
{ "token": "eyJleHAiOjE3...", "expiresAt": "2026-12-02T12:00:00.000Z", "expiresIn": 43200000 }
```
**401** → `{ "message": "Contraseña incorrecta" }` (fallo contabilizado).
**429** → `{ "message": "Demasiados intentos. Intenta de nuevo en 15 min." }` (máx. 5 fallos / 15 min por IP).
**503** → `{ "message": "Autenticación no configurada en el servidor. Define APP_PASSWORD y AUTH_SECRET." }`

### Respuestas de las rutas protegidas

| Código | Cuándo |
|---|---|
| `401` | Falta el token, es inválido, está manipulado o caducó. |
| `503` | El servidor no tiene `APP_PASSWORD` / `AUTH_SECRET` configurados. |

> **Configuración:** `APP_PASSWORD` (contraseña compartida) y `AUTH_SECRET` (secreto de firma) en el
> `.env` del backend. Ver `backend/.env.example`.

---

## 0.1 Health check

### `GET /health`
**Respuesta 200**
```json
{ "status": "OK", "timestamp": "2026-12-01T12:00:00.000Z" }
```

---

## 1. Usuarios — `/api/usuarios`

### `GET /api/usuarios`
Lista los jugadores **activos** (`activo` distinto de `false`) ordenados por `nombre`.

**Respuesta 200**
```json
[
  {
    "_id": "65f...",
    "nombre": "FANO",
    "dojos": 12.5,
    "pendejos": 1,
    "mimidos": 0,
    "castitontos": 2,
    "chescos": 3,
    "deuda": 150,
    "avatar": "mario",
    "fotoUrl": "/api/usuarios/65f.../foto?v=1700000000000",
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "total": 9.5,
    "id": "65f..."
  }
]
```
> `total` e `id` aparecen porque el schema usa `toJSON: { virtuals: true }`.

### `GET /api/usuarios/:id`
**200** → un usuario. **404** → `{ "message": "Usuario no encontrado" }`.

### `POST /api/usuarios`
**Body**
```json
{ "nombre": "MARIO", "avatar": "mario", "dojos": 0, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 0, "deuda": 0 }
```
**201** → usuario creado (nace con `activo: true`). **400** → nombre vacío o duplicado de un jugador
activo. **401** → sin token.
Si el nombre coincide con un jugador **eliminado**, se reactiva ese mismo documento con los puntos y
la deuda a cero (`201`).

### `PUT /api/usuarios/:id`
Actualiza solo **`nombre` y `avatar`** (validación con `runValidators`). Cualquier otro campo del body
—en especial los puntos— se ignora: los puntos solo se mueven por conteo, apuestas o `/puntos` (deltas).
**Body**: `{ "nombre"?: string, "avatar"?: AvatarId }`.
**200** → usuario actualizado. **400** → id inválido, sin datos válidos o error de validación.
**404** → no encontrado. **401** → sin token.

### `PUT /api/usuarios/:id/puntos`
Suma incrementos (delta) a las categorías indicadas con `$inc` **atómico** (no pisa movimientos
concurrentes, como una apuesta al resolverse).
**Body**
```json
{ "dojos": 1, "pendejos": -0.5, "mimidos": 0, "castitontos": 0, "chescos": 2 }
```
Cada valor debe ser un número finito (se redondea a 2 decimales); si no, **400**.
**200** → usuario actualizado. **400** → id inválido, valor no numérico o sin puntos que actualizar.
**404** → no encontrado.

### `DELETE /api/usuarios/:id`
**Borrado lógico:** marca `activo: false`, elimina la foto del disco y conserva el historial (registros
semanales, apuestas y highscores siguen resolviendo su nombre). El jugador deja de aparecer en
`GET /usuarios`, `GET /tabla-global*` y `GET /banco/usuarios`.
**200** → `{ "message": "Usuario eliminado" }`. **400** → id inválido. **404** → no encontrado.
**409** → ya estaba eliminado, tiene deuda pendiente (`deuda > 0`) o participa en una apuesta
`pendiente` (hay que resolverla o cancelarla antes).

### `GET /api/usuarios/:id/historial`
Últimos 10 `RegistroSemanal` del usuario, ordenados por `semana` desc.
**200** → `RegistroSemanal[]`.

### `POST /api/usuarios/:id/foto`  *(multipart/form-data)*
**Campo:** `foto` (archivo imagen `jpeg|jpg|png|gif|webp`, ≤ 5 MB). Se procesa en memoria y se
guarda en MongoDB (`fotoData`/`fotoMime`, ocultos en los listados), así sobrevive a los redespliegues
del disco efímero. `fotoUrl` pasa a apuntar al endpoint público con una versión para evitar caché.
**200**
```json
{ "message": "Foto subida correctamente", "fotoUrl": "/api/usuarios/65f.../foto?v=1700000000000", "usuario": { ... } }
```
**400** → sin archivo / tipo inválido / id inválido. **401** → sin token. **404** → usuario no encontrado.

### `GET /api/usuarios/:id/foto`
Devuelve la imagen con su `Content-Type` y caché larga (la URL incluye `?v=`).
**200** → bytes de la imagen. **404** → el jugador no tiene foto.
Las fotos antiguas guardadas en disco (`/uploads/avatars/...`) se siguen sirviendo mientras el
archivo exista.

### `DELETE /api/usuarios/:id/foto`
Borra el binario de la base de datos y cualquier archivo antiguo en disco.
**200** → `{ "message": "Foto eliminada", "usuario": { ... } }`. **404** → no encontrado.

---

## 2. Conteo semanal — `/api/conteo-semanal`

### `GET /api/conteo-semanal`
Todos los registros (populate `usuario.nombre`), orden `semana` desc.
Cada registro incluye `origen` (`"conteo"` o `"apuesta"`), `apuesta` (id, si aplica) y `detalle`.
**200** → `RegistroSemanal[]`.

### `GET /api/conteo-semanal/ultimas-dos-semanas`
Registros de la **semana actual y la anterior** (etiquetas `AAAA-Snn` con semanas de lunes a domingo
contadas desde el primer lunes de enero), orden `semana` desc.
**200** → `RegistroSemanal[]`.

> La semana se calcula igual que en la app (`mobile/utils/semana.ts`) mediante
> `backend/src/services/semanaService.js`. Si la base tiene registros antiguos con `semana` en
> formato inválido, se incluyen por `createdAt` dentro de los últimos 14 días (H-04 y H-11 resueltos).

### `POST /api/conteo-semanal`
Registra un conteo y actualiza los totales del usuario.
**Body**
```json
{ "usuarioId": "65f...", "semana": "2026-S48", "dojos": 1, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 2 }
```
`semana` es opcional: si falta se usa la semana actual; si viene con formato distinto de `AAAA-Snn`
responde **400** (`La semana debe tener el formato AAAA-Snn`).
El jugador debe existir y estar **activo**; si está eliminado responde **400**
(`Jugador no encontrado o eliminado`) y no modifica nada.
Cada punto debe ser un número finito (`"1"` se acepta como `1`; `"abc"` responde **400**). Los totales
del jugador se actualizan con `$inc` atómico.
**409** si el jugador ya tiene `dojos > 0` en un registro de **conteo** de esa semana
(`<nombre> ya tiene dojos en la semana AAAA-Snn. Solo se permite un conteo por semana; edita el
registro existente.`). Los registros de apuesta no cuentan.
**201** → registro populado. **400** → error de validación. **401** → sin token. **409** → conteo
duplicado en la semana.

### `POST /api/conteo-semanal/batch`
Registra varios conteos y actualiza cada usuario.
**Body**
```json
{
  "semana": "2026-S48",
  "registros": [
    { "usuarioId": "65f...", "dojos": 1, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 0 },
    { "usuarioId": "660...", "dojos": 0, "pendejos": 2, "mimidos": 0, "castitontos": 0, "chescos": 1 }
  ]
}
```
**201** → `RegistroSemanal[]`. **400** → semana inválida (mismo formato `AAAA-Snn`), lista vacía,
jugador inexistente/eliminado, valor no numérico o error. Todos los registros se validan **antes** de
escribir: si uno falla, no se guarda ninguno. **401** → sin token. **409** → alguno de los jugadores ya
tiene dojos de conteo en esa semana (mismo mensaje que el `POST` individual); no se escribe nada.

### `GET /api/conteo-semanal/historial`
Historial completo agrupado por semana, orden desc. Incluye los registros de conteo normal y los
movimientos de apuestas (`origen: "apuesta"`, con `apuesta` (id), `rol`, `detalle` y el delta en el
tipo apostado). Los movimientos de una misma apuesta comparten `apuesta`; la app los agrupa en un bloque.
**200**
```json
[
  {
    "semana": "2026-S48",
    "registros": [
      { "_id": "...", "usuario": { "_id": "...", "nombre": "FANO", "avatar": "mario", "fotoUrl": null }, "semana": "2026-S48", "origen": "conteo", "dojos": 1, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 0, "historialModificaciones": [] },
      { "_id": "...", "usuario": { "_id": "...", "nombre": "FANO" }, "semana": "2026-S48", "origen": "apuesta", "apuesta": "...", "rol": "ganador", "detalle": "Ganó la apuesta de 0.5 dojos", "dojos": 1.5, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 0 }
    ]
  }
]
```

### `PUT /api/conteo-semanal/:id`
Edita un registro; guarda auditoría y ajusta totales del usuario por la diferencia (`$inc` atómico).
**Body**
```json
{ "dojos": 2, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 0 }
```
**200** → registro actualizado y populado. **404** → no encontrado. **400** → valor no numérico o
registro de apuesta (no editable; hay que resolver/cancelar la apuesta original). **401** → sin token.

---

## 3. Tabla global — `/api/tabla-global`

### `GET /api/tabla-global`
Todos los usuarios (igual que `/usuarios`).
**200** → `Usuario[]`.

### `GET /api/tabla-global/resumen`
Resumen por usuario con totales y suma de últimas 2 semanas.
**200**
```json
[
  {
    "usuario": "FANO",
    "totales": { "dojos": 12.5, "pendejos": 1, "mimidos": 0, "castitontos": 2, "chescos": 3, "total": 9.5 },
    "ultimasDosSemanas": { "dojos": 2, "pendejos": 0, "mimidos": 0, "castitontos": 0, "chescos": 0 }
  }
]
```
> Usa el mismo filtro defectuoso de fechas (H-04).

### `GET /api/tabla-global/exportar`
Devuelve un `.xlsx`.
**Headers**
```
Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
Content-Disposition: attachment; filename=SMASH_2025.xlsx
```
**200** → binario Excel.

---

## 4. Banco — `/api/banco`

### `GET /api/banco`
Devuelve el banco (lo crea en 0 si no existe).
**200** → `{ "_id": "...", "total": 2500, "createdAt": "...", "updatedAt": "..." }`.

### `POST /api/banco/pago`
Registra un pago (ahorro o abono a deuda).
**Body**
```json
{ "usuarioId": "65f...", "monto": 100, "descripcion": "Ahorro semanal", "pagoDeuda": false }
```
**201**
```json
{ "transaccion": { "_id": "...", "usuario": "65f...", "monto": 100, "tipo": "pago", "descripcion": "Ahorro semanal", "createdAt": "...", "updatedAt": "..." }, "bancoTotal": 2600 }
```
- `pagoDeuda=false` → `tipo:"pago"`.
- `pagoDeuda=true` → `tipo:"pago_deuda"` y reduce `usuario.deuda` (mínimo 0).

### `POST /api/banco/gasto`
Registra un gasto/retiro.
**Body**
```json
{ "usuarioId": "65f...", "monto": 50, "descripcion": "Pizza" }
```
**201** → `{ "transaccion": {..., "tipo":"retiro"}, "bancoTotal": 2550 }`.
**400** → falta usuario / monto inválido / falta descripción / saldo insuficiente.

### `GET /api/banco/historial`
Últimas 50 transacciones (populate `usuario.nombre|avatar|fotoUrl`), `createdAt` desc.
**200** → `Transaccion[]`.

### `GET /api/banco/usuarios`
**200** → `[{ "_id": "...", "nombre": "FANO", "deuda": 150 }]`.

---

## 5. Apuestas — `/api/apuestas`

### `GET /api/apuestas`
Todas las apuestas (populate participantes, ganador y `cambios.usuario`), `createdAt` desc.
Incluye `semana`, `cambios`, `resueltaEn` y `estado`.
**200** → `Apuesta[]`.

### `GET /api/apuestas/historial`
Apuestas con `estado: "resuelta"`, últimas 20.
**200** → `Apuesta[]`.

### `POST /api/apuestas`
Crea una apuesta entre 2 o más jugadores. Exige token (`401` sin él).
**Body**
```json
{ "participantes": ["65f...", "660...", "661...", "662..."], "tipoPunto": "dojos", "cantidad": 0.5 }
```
**Validaciones**
- `participantes`: 2+, `ObjectId` válidos y sin repetir; deben existir.
- `tipoPunto`: `dojos | pendejos | chescos | mimidos | castitontos`.
- `cantidad`: número finito > 0 (se redondea a 2 decimales).
- **Saldo:** cada participante debe tener al menos `cantidad` del tipo apostado. Solo se apuesta con
  puntos existentes.
**201** → apuesta populada en estado `pendiente` (incluye `semana` y `cambios: []`).
**400** → datos inválidos, participante inexistente o saldo insuficiente (mensaje con los nombres).

### `POST /api/apuestas/:id/resolver`
**Body** `{ "ganadorId": "65f..." }` — el jugador **elegido**: con `dojos` es el **ganador**; con
`pendejos | mimidos | castitontos | chescos` es el **perdedor** (la app lo etiqueta así).
- Exige token y que el estado sea `pendiente`.
- **Reclamo atómico:** solo la primera petición resuelve. Una segunda petición (doble toque,
  reintento o dos dispositivos) responde **409** y **no** vuelve a mover puntos. El elegido debe ser
  participante: se exige en el mismo filtro del reclamo (si no, **400** y la apuesta sigue pendiente).
- Los demás participantes: `$inc: { [tipoPunto]: -cantidad }` con filtro `[tipoPunto] >= cantidad`
  (nadie queda en negativo).
- Elegido: `$inc: { [tipoPunto]: cantidad × (n − 1) }`. El total de puntos no cambia (suma 0).
  Ej. 4 jugadores × 0.5 → elegido +1.5, cada uno de los otros 3 −0.5.
- Si un débito o el abono falla (saldo cambió desde la creación, error de base de datos), se
  devuelven los débitos ya aplicados, la apuesta vuelve a `pendiente` y responde **400**.
- Al resolver, crea un `RegistroSemanal` por participante con `origen: "apuesta"`, `apuesta` (id),
  `rol`, `detalle` y el delta del tipo apostado. Así el historial distingue apuestas del conteo normal.

| Tipo apostado | Elegido | `rol` elegido | Los demás | `rol` demás |
|---|---|---|---|---|
| `dojos` | gana `+cantidad × (n−1)` | `ganador` | `−cantidad` | `perdedor` |
| `pendejos`, `mimidos`, `castitontos`, `chescos` | pierde: recibe `+cantidad × (n−1)` | `perdedor` | `−cantidad` (se libran) | `ganador` |

**200** → apuesta resuelta (populada) con `cambios` (`{ usuario: {_id, nombre}, delta, rol }`),
`ganador`, `semana` y `resueltaEn`.
**400** → elegido no participante o saldo insuficiente. **404** → no encontrada. **409** → ya resuelta
o cancelada.

### `DELETE /api/apuestas/:id`
Cancela una apuesta **pendiente** (atómico). No mueve puntos.
**200** → `{ "message": "Apuesta cancelada" }`. **404** → no encontrada.
**409** → ya resuelta o cancelada.

---

## 6. Highscores — `/api/highscores`

Juegos válidos: `flappy-yoshi`, `snake`, `tetris`, `pacman`.

### `GET /api/highscores/:juego/global`
El récord más alto de un juego (populate usuario). Si no hay → `{ "puntuacion": 0 }`.
**200** → `Highscore` | `{ puntuacion: 0 }`.

### `GET /api/highscores/:juego/usuario/:usuarioId`
Récord de un usuario en un juego. Si no hay → `{ "puntuacion": 0 }`.

### `GET /api/highscores/:juego`
Top 10 del juego. **400** → `{ "error": "Juego no valido" }`.

### `POST /api/highscores`
Guarda/actualiza (solo si es mayor).
**Body**
```json
{ "juego": "snake", "usuarioId": "65f...", "puntuacion": 42 }
```
**200** → highscore con usuario populado. **400** → faltan campos. **404** → usuario no encontrado.

### `GET /api/highscores`
Resumen del récord global de cada juego.
**200**
```json
{
  "flappy-yoshi": { "_id": "...", "juego": "flappy-yoshi", "usuario": { "nombre": "FANO" }, "puntuacion": 30 },
  "snake": { "puntuacion": 0 },
  "tetris": { "puntuacion": 0 },
  "pacman": { "puntuacion": 0 }
}
```

---

## 7. Rifa del Dojo — `/api/dojo-rifa`

### `POST /api/dojo-rifa`
Guarda una rifa terminada.
**Body**
```json
{
  "nombre": "Rifa del Dojo - 01/12/2026",
  "resultados": [
    { "cosa": "LAVAR TRASTES", "jugador": "FANO" },
    { "cosa": "SACAR BASURA", "jugador": "CHINO" }
  ]
}
```
**201**
```json
{ "message": "Rifa guardada exitosamente", "rifa": { "_id": "...", "nombre": "...", "resultados": [...], "totalCosas": 2, "fechaCreacion": "...", "createdAt": "...", "updatedAt": "..." } }
```
**400** → sin resultados. **500** → error.

### `GET /api/dojo-rifa/ultima`
Última rifa guardada. **200** → `DojoRifa`. **404** → `{ "error": "No hay rifas guardadas" }`.

### `GET /api/dojo-rifa`
Últimas 10 rifas, `createdAt` desc. **200** → `DojoRifa[]`.

### `DELETE /api/dojo-rifa/:id`
**200** → `{ "message": "Rifa eliminada" }`.

---

## 8. Códigos de estado usados

| Código | Cuándo |
|---|---|
| `200` | GET/PUT/DELETE exitoso. |
| `201` | Creación exitosa (usuarios, registros, transacciones, apuestas, rifas, highscores). |
| `400` | Validación/negocio (nombre duplicado, saldo insuficiente, juego inválido, etc.). |
| `401` | Operación sensible sin token válido (`/auth/login` con contraseña incorrecta). |
| `404` | Recurso no encontrado. |
| `429` | Demasiados intentos de inicio de sesión (5 fallos / 15 min). |
| `500` | Error interno (fallo de DB, etc.). |
| `503` | Autenticación no configurada en el servidor. |

---

## 9. Notas de integración

- El cliente envía siempre `Content-Type: application/json` salvo la subida de foto.
- `getFotoUrl(path)` en `services/api.ts` construye la URL absoluta: quita `/api` del `API_URL` y
  concatena `/uploads/...`.
- La exportación Excel **no** está integrada en la UI móvil: `tabla.tsx` solo muestra un `Alert`
  informativo (la función `exportarExcel` existe en `api.ts` pero no se usa en la pantalla).
- No hay versión de API (`/v1`); cualquier cambio puede romper clientes desplegados.

---

_Fin del documento 05._
