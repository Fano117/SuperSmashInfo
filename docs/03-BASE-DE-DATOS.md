# 03 — Base de Datos: Diagrama y Diccionario

**Motor:** MongoDB (documental)
**ODM:** Mongoose 8
**Base:** `supersmashinfo` (por defecto en `MONGODB_URI`)
**Fecha:** 2026-12-01

> El sistema **no** usa migraciones ni `enum` a nivel de base de datos más allá de lo que define
> Mongoose. Los "esquemas" son la fuente de verdad. Este documento reconstruye las colecciones,
> relaciones, índices y validaciones reales.

---

## 1. Diagrama entidad-relación (ERD)

> Vista lógica. En MongoDB las relaciones son **referencias por `ObjectId`** (`ref`) o documentos
> **embebidos** (rutas que no crean colección propia: `historialModificaciones`, `resultados`).

```mermaid
erDiagram
    USUARIO {
        ObjectId _id PK
        string nombre UK "único, trim"
        number dojos "default 0 (suma)"
        number pendejos "default 0 (resta)"
        number mimidos "default 0 (resta)"
        number castitontos "default 0 (resta)"
        number chescos "default 0 (neutral)"
        number deuda "default 0"
        string avatar "default 'mario'"
        string fotoUrl "default null"
        binary fotoData "select:false (bytes)"
        boolean activo "default true (borrado lógico)"
        date createdAt
        date updatedAt
    }

    REGISTRO_SEMANAL {
        ObjectId _id PK
        ObjectId usuario FK "ref Usuario (required)"
        string semana "AAAA-Snn lun-dom (required)"
        number dojos
        number pendejos
        number mimidos
        number castitontos
        number chescos
        date createdAt
        date updatedAt
    }

    MODIFICACION {
        date fecha "default now"
        object valoresAnteriores "dojos,pendejos,mimidos,castitontos,chescos"
        object valoresNuevos "dojos,pendejos,mimidos,castitontos,chescos"
    }

    BANCO {
        ObjectId _id PK
        number total "default 0 (singleton)"
        date createdAt
        date updatedAt
    }

    TRANSACCION {
        ObjectId _id PK
        ObjectId usuario FK "ref Usuario (opcional)"
        number monto
        string tipo "'pago' | 'pago_deuda' | 'retiro'"
        string descripcion "default ''"
        boolean prestamo "solo retiro; ausente = préstamo"
        date createdAt
        date updatedAt
    }

    APUESTA {
        ObjectId _id PK
        array participantes FK "ref[] Usuario (>= 2)"
        string tipoPunto "'dojos'|'pendejos'|'chescos'|'mimidos'|'castitontos'"
        number cantidad
        ObjectId ganador FK "ref Usuario (nullable)"
        string estado "'pendiente'|'resuelta'|'cancelada'"
        date createdAt
        date updatedAt
    }

    HIGHSCORE {
        ObjectId _id PK
        string juego "'flappy-yoshi'|'snake'|'tetris'|'pacman'"
        ObjectId usuario FK "ref Usuario (required)"
        number puntuacion "min 0"
        date createdAt
        date updatedAt
    }

    DOJO_RIFA {
        ObjectId _id PK
        string nombre "default 'Rifa del Dojo'"
        number totalCosas "default 0"
        date fechaCreacion "default now"
        date createdAt
        date updatedAt
    }

    RESULTADO_RIFA {
        ObjectId _id PK
        string cosa "required"
        string jugador "required"
    }

    USUARIO ||--o{ REGISTRO_SEMANAL : "tiene registros"
    USUARIO ||--o{ TRANSACCION : "realiza"
    USUARIO ||--o{ HIGHSCORE : "posee récords"
    USUARIO }o--o{ APUESTA : "participa"
    USUARIO ||--o| APUESTA : "gana"
    REGISTRO_SEMANAL ||--o{ MODIFICACION : "contiene (embebido)"
    DOJO_RIFA ||--o{ RESULTADO_RIFA : "contiene (embebido)"
```

### Leyenda de relaciones

| Relación | Cardinalidad | Implementación | Borrado |
|---|---|---|---|
| Usuario → RegistroSemanal | 1 : N | `RegistroSemanal.usuario: ObjectId ref` | Sin cascada (quedan huérfanos) |
| Usuario → Transaccion | 1 : N | `Transaccion.usuario: ObjectId ref` (opcional) | Sin cascada |
| Usuario → Highscore | 1 : N (pero único por juego) | `Highscore.usuario: ObjectId ref` + índice único compuesto | Sin cascada |
| Usuario ↔ Apuesta | N : M | `Apuesta.participantes: [ObjectId ref]` | Sin cascada |
| Usuario → Apuesta (ganador) | 1 : 0..1 | `Apuesta.ganador: ObjectId ref` | — |
| Apuesta → RegistroSemanal | 1 : N | `RegistroSemanal.apuesta: ObjectId ref` | Movimientos de la apuesta en el historial (`origen: 'apuesta'`) |
| RegistroSemanal → Modificacion | 1 : N | **Embebido** (`historialModificaciones[]`) | Se borra con el documento |
| DojoRifa → ResultadoRifa | 1 : N | **Embebido** (`resultados[]`) | Se borra con el documento |
| Banco → Transaccion | 1 : N (conceptual) | No hay FK; el banco es un acumulador | — |

> ⚠️ No hay `onDelete`/cascada. Al eliminar un usuario, sus registros, transacciones, highscores y
> participaciones en apuestas **quedan apuntando a un `_id` inexistente**.

---

## 2. Diccionario de datos por colección

### 2.1 `usuarios`

| Campo | Tipo Mongoose | Requerido | Default | Reglas / Notas |
|---|---|---|---|---|
| `_id` | ObjectId | auto | — | PK |
| `nombre` | String | ✅ | — | `unique`, `trim`. Mensaje: "El nombre es requerido". |
| `dojos` | Number | — | `0` | Suma al total. |
| `pendejos` | Number | — | `0` | Resta al total. |
| `mimidos` | Number | — | `0` | Resta al total. |
| `castitontos` | Number | — | `0` | Resta al total. |
| `chescos` | Number | — | `0` | **Neutral** (no afecta total). |
| `deuda` | Number | — | `0` | Puede crecer con gastos; se reduce con abonos. |
| `avatar` | String | — | `'mario'` | Sin `enum` en backend; el frontend restringe a 18 avatares. |
| `fotoUrl` | String | — | `null` | Ruta relativa (`/api/usuarios/:id/foto?v=...`; formato antiguo `/uploads/avatars/...`). |
| `fotoData` | Buffer | — | — | **`select: false`**. Bytes de la foto; no se envía en los listados. |
| `fotoMime` | String | — | — | **`select: false`**. `Content-Type` de la foto (`image/png`, …). |
| `activo` | Boolean | — | `true` | Borrado lógico. `false` = eliminado: no se lista, pero su historial y apuestas resueltas siguen apuntando a él. |
| `createdAt` | Date | auto | — | `timestamps: true` |
| `updatedAt` | Date | auto | — | `timestamps: true` |
| `total` | **Virtual** | — | — | `dojos − pendejos − mimidos − castitontos`. Se incluye en JSON/toObject. |

**Índices:** `nombre` (único). Los listados filtran `activo: { $ne: false }` (los documentos antiguos
sin el campo se consideran activos).

### 2.2 `registrosemanals` (colección de `RegistroSemanal`)

| Campo | Tipo | Requerido | Default | Notas |
|---|---|---|---|---|
| `_id` | ObjectId | auto | — | PK |
| `usuario` | ObjectId → `Usuario` | ✅ | — | FK |
| `semana` | String | ✅ | — | Formato `AAAA-Snn` con semanas de **lunes a domingo contadas desde el primer lunes de enero**. No hay índice único: la regla "un conteo por semana" se valida en la API (`409`). |
| `origen` | String | — | `'conteo'` | `enum: ['conteo','apuesta']`. Distingue el conteo normal de los movimientos de apuestas. |
| `apuesta` | ObjectId → `Apuesta` | ❌ | `null` | Apuesta que generó el movimiento (solo si `origen: 'apuesta'`). |
| `detalle` | String | — | `''` | Texto legible para el historial (p. ej. `Ganó la apuesta de 0.5 dojos`, `Se libró de la apuesta de 0.5 mimidos`). |
| `rol` | String | ❌ | — | `enum: ['ganador','perdedor']`. Solo en `origen: 'apuesta'`: resultado del jugador en la apuesta (con dojos gana el elegido; con el resto de puntos el elegido pierde y los demás se libran). |
| `dojos` | Number | — | `0` | |
| `pendejos` | Number | — | `0` | |
| `mimidos` | Number | — | `0` | |
| `castitontos` | Number | — | `0` | |
| `chescos` | Number | — | `0` | |
| `historialModificaciones` | `[Modificacion]` | — | `[]` | Auditoría embebida. |
| `createdAt` / `updatedAt` | Date | auto | — | |

**Subdocumento `Modificacion`** (`_id: false`):

| Campo | Tipo | Notas |
|---|---|---|
| `fecha` | Date | default `Date.now` |
| `valoresAnteriores` | `{dojos,pendejos,mimidos,castitontos,chescos}` (Number) | snapshot previo |
| `valoresNuevos` | `{dojos,pendejos,mimidos,castitontos,chescos}` (Number) | snapshot nuevo |

**Índices declarados (2026-12-05):**

```js
// RN-02 en la base: un solo conteo con dojos > 0 por (usuario, semana). Frena la carrera
// "comprobar y luego insertar" de peticiones simultáneas (T-CON-03/06).
registroSemanalSchema.index(
  { usuario: 1, semana: 1 },
  { name: 'conteo_dojos_unico_por_semana', unique: true,
    partialFilterExpression: { origen: 'conteo', dojos: { $gt: 0 } } }
);
registroSemanalSchema.index({ apuesta: 1 }, { sparse: true }); // movimientos de una apuesta
```

> Los registros antiguos **sin** `origen` quedan fuera del índice parcial; la ruta los sigue revisando
> por consulta. **Antes de desplegar**, comprueba que producción no tenga ya duplicados (si los hay,
> Mongoose no podrá crear el índice y lo registrará en el log):
>
> ```js
> db.registrosemanals.aggregate([
>   { $match: { origen: "conteo", dojos: { $gt: 0 } } },
>   { $group: { _id: { u: "$usuario", s: "$semana" }, n: { $sum: 1 } } },
>   { $match: { n: { $gt: 1 } } }
> ])
> ```
>
> La `semana` se guarda en forma canónica (`2026-S1`, nunca `2026-S01`) y con rango 1–53.

### 2.3 `bancos` (documento singleton)

| Campo | Tipo | Requerido | Default |
|---|---|---|---|
| `_id` | ObjectId | auto | — |
| `total` | Number | — | `0` |
| `createdAt` / `updatedAt` | Date | auto | — |

> Desde 2026-12-05 se obtiene con `findOne().sort({ createdAt: 1 })` y, si no existe, se crea por upsert
> con el `_id` fijo `000000000000000000000001` (dos peticiones simultáneas ya no crean dos bancos,
> T-BAN-11). Los gastos descuentan con filtro `total >= monto` (nunca negativo).
>
> Antes: se obtenía con `Banco.findOne()`; se creaba con `total: 0` si no existía. **Debe existir un único
> documento.** Las actualizaciones usan `$inc`.

### 2.4 `transaccions`

| Campo | Tipo | Requerido | Default | Notas |
|---|---|---|---|---|
| `_id` | ObjectId | auto | — | |
| `usuario` | ObjectId → `Usuario` | ❌ (opcional) | — | Puede ser `null`. |
| `monto` | Number | ✅ | — | Positivo; el signo lo da el `tipo`. |
| `tipo` | String | ✅ | — | `enum: ['pago','pago_deuda','retiro']` |
| `descripcion` | String | — | `''` | |
| `prestamo` | Boolean | — | — | Solo en `retiro` (desde 2026-12-08). `true` = "Préstamo Smash" (sumó deuda); `false` = gasto sin deuda. Ausente en datos antiguos ⇒ se trata como préstamo. |
| `createdAt` / `updatedAt` | Date | auto | — | |

**Índices:** no declarados (solo `_id`). El historial ordena por `createdAt` desc y limita a 50.
**Coherencia:** `deuda` de un jugador = reproducción de sus `retiro` con `prestamo !== false` menos
abonos (`pago_deuda`) con suelo 0; el banco sigue siendo Σ pagos − Σ retiros (todos).

### 2.5 `apuestas`

| Campo | Tipo | Requerido | Default | Notas |
|---|---|---|---|---|
| `_id` | ObjectId | auto | — | |
| `participantes` | `[ObjectId → Usuario]` | ✅ (cada uno) | — | ≥ 2 y sin repetir; validado en esquema y en la ruta. |
| `tipoPunto` | String | ✅ | — | `enum: ['dojos','pendejos','chescos','mimidos','castitontos']` |
| `cantidad` | Number | ✅ | — | `min: 0.01`; se redondea a 2 decimales. |
| `semana` | String | — | `''` | Semana `AAAA-Snn` en la que se abrió; se usa para el historial. |
| `ganador` | ObjectId → `Usuario` | ❌ | — | Se asigna al resolver. |
| `estado` | String | — | `'pendiente'` | `enum: ['pendiente','resuelta','cancelada']` |
| `cambios` | `[Cambio]` | — | `[]` | Auditoría: un `{ usuario, delta, rol }` por participante al resolver. |
| `resueltaEn` | Date | ❌ | — | Momento de la resolución. |
| `createdAt` / `updatedAt` | Date | auto | — | |

**Subdocumento `Cambio`** (`_id: false`): `usuario` (ObjectId → `Usuario`), `delta` (Number) y `rol`
(`'ganador' | 'perdedor'`). El delta es `+cantidad × (n − 1)` para el elegido y `−cantidad` para el
resto; la suma de los deltas es siempre `0`. Con `dojos` el elegido es `ganador`; con el resto de
puntos el elegido es `perdedor` y los demás `ganador`.

**Índices:** no declarados.

### 2.6 `highscores`

| Campo | Tipo | Requerido | Default | Notas |
|---|---|---|---|---|
| `_id` | ObjectId | auto | — | |
| `juego` | String | ✅ | — | `enum: ['flappy-yoshi','snake','tetris','pacman']` |
| `usuario` | ObjectId → `Usuario` | ✅ | — | FK |
| `puntuacion` | Number | ✅ | — | `min: 0` |
| `createdAt` / `updatedAt` | Date | auto | — | |

**Índices declarados:**
```js
highscoreSchema.index({ juego: 1, puntuacion: -1 });            // ranking por juego
highscoreSchema.index({ juego: 1, usuario: 1 }, { unique: true }); // 1 récord por usuario/juego
```

### 2.7 `dojorifas`

| Campo | Tipo | Requerido | Default | Notas |
|---|---|---|---|---|
| `_id` | ObjectId | auto | — | |
| `nombre` | String | — | `'Rifa del Dojo'` | Se envía como `Rifa del Dojo - <fecha>`. |
| `resultados` | `[ResultadoRifa]` | — | `[]` | Embebido. |
| `totalCosas` | Number | — | `0` | = `resultados.length` al guardar. |
| `fechaCreacion` | Date | — | `Date.now` | |
| `clave` | String | — | — | **Nuevo 2026-12-05.** Clave de idempotencia que envía la app; opcional. |
| `createdAt` / `updatedAt` | Date | auto | — | |

**Subdocumento `ResultadoRifa`:**

| Campo | Tipo | Requerido |
|---|---|---|
| `_id` | ObjectId | auto |
| `cosa` | String | ✅ |
| `jugador` | String | ✅ (nombre, **no** FK) |

**Índices:** `clave` único parcial (`partialFilterExpression: { clave: { $type: "string" } }`): las rifas
sin clave (antiguas) no chocan entre sí. Se ordena por `createdAt` desc (desempate por `_id`).

---

## 3. DDL — MongoDB (`mongosh`)

> Script de creación explícita. Mongoose crea colecciones automáticamente, pero esto documenta
> índices y validadores equivalentes.

```javascript
use("supersmashinfo");

// ---------- USUARIOS ----------
db.createCollection("usuarios", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["nombre"],
      properties: {
        nombre:       { bsonType: "string", description: "Nombre único del jugador" },
        dojos:        { bsonType: "number", minimum: 0 },
        pendejos:     { bsonType: "number", minimum: 0 },
        mimidos:      { bsonType: "number", minimum: 0 },
        castitontos:  { bsonType: "number", minimum: 0 },
        chescos:      { bsonType: "number", minimum: 0 },
        deuda:        { bsonType: "number" },
        avatar:       { bsonType: "string" },
        fotoUrl:      { bsonType: ["string", "null"] },
        fotoData:     { bsonType: "binData" },
        fotoMime:     { bsonType: "string" },
        activo:       { bsonType: "bool" },
        createdAt:    { bsonType: "date" },
        updatedAt:    { bsonType: "date" }
      }
    }
  }
});
db.usuarios.createIndex({ nombre: 1 }, { unique: true });

// ---------- REGISTROS SEMANALES ----------
db.createCollection("registrosemanals", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["usuario", "semana"],
      properties: {
        usuario:      { bsonType: "objectId" },
        semana:       { bsonType: "string", pattern: "^[0-9]{4}-S[0-9]{1,2}$" },
        origen:       { enum: ["conteo", "apuesta"] },
        apuesta:      { bsonType: ["objectId", "null"] },
        detalle:      { bsonType: "string" },
        rol:          { enum: ["ganador", "perdedor"] },
        dojos:        { bsonType: "number" },
        pendejos:     { bsonType: "number" },
        mimidos:      { bsonType: "number" },
        castitontos:  { bsonType: "number" },
        chescos:      { bsonType: "number" },
        historialModificaciones: { bsonType: "array" }
      }
    }
  }
});
db.registrosemanals.createIndex(
  { usuario: 1, semana: 1 },
  { name: "conteo_dojos_unico_por_semana", unique: true,
    partialFilterExpression: { origen: "conteo", dojos: { $gt: 0 } } }
);
db.registrosemanals.createIndex({ apuesta: 1 }, { sparse: true });
db.registrosemanals.createIndex({ semana: -1 });

// ---------- BANCO (singleton) ----------
db.createCollection("bancos");
// Único documento: la API lo crea con _id fijo ObjectId("000000000000000000000001") si no existe.

// ---------- TRANSACCIONES ----------
db.createCollection("transaccions", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["monto", "tipo"],
      properties: {
        usuario:     { bsonType: ["objectId", "null"] },
        monto:       { bsonType: "number" },
        tipo:        { enum: ["pago", "pago_deuda", "retiro"] },
        descripcion: { bsonType: "string" }
      }
    }
  }
});
db.transaccions.createIndex({ createdAt: -1 });

// ---------- APUESTAS ----------
db.createCollection("apuestas", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["participantes", "tipoPunto", "cantidad"],
      properties: {
        participantes: { bsonType: "array", minItems: 2, items: { bsonType: "objectId" } },
        tipoPunto:     { enum: ["dojos","pendejos","chescos","mimidos","castitontos"] },
        cantidad:      { bsonType: "number", minimum: 0.01 },
        semana:        { bsonType: "string" },
        ganador:       { bsonType: ["objectId", "null"] },
        estado:        { enum: ["pendiente","resuelta","cancelada"] },
        cambios:       { bsonType: "array" },
        resueltaEn:    { bsonType: ["date", "null"] }
      }
    }
  }
});

// ---------- HIGHSCORES ----------
db.createCollection("highscores", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["juego", "usuario", "puntuacion"],
      properties: {
        juego:      { enum: ["flappy-yoshi","snake","tetris","pacman"] },
        usuario:    { bsonType: "objectId" },
        puntuacion: { bsonType: "number", minimum: 0 }
      }
    }
  }
});
db.highscores.createIndex({ juego: 1, puntuacion: -1 });
db.highscores.createIndex({ juego: 1, usuario: 1 }, { unique: true });

// ---------- DOJO RIFA ----------
db.createCollection("dojorifas");
db.dojorifas.createIndex({ createdAt: -1 });
db.dojorifas.createIndex(
  { clave: 1 },
  { unique: true, partialFilterExpression: { clave: { $type: "string" } } }
);
```

### Script de seed

`backend/src/seed.js` (ejecutado con `npm run seed`):

1. **Limpia** `usuarios` y `bancos`.
2. Inserta 4 usuarios: `CHINO`, `M.N`, `M.B`, `FANO` (todos en 0).
3. Crea un `Banco` con `total: 0`.

> ⚠️ El seed **solo** limpia usuarios y banco; deja intactos registros, transacciones, apuestas,
> highscores y rifas (que quedarán huérfanos de los usuarios borrados).

---

## 4. Consultas clave (lógica de negocio en base de datos)

| Operación | Endpoint | Operación Mongo |
|---|---|---|
| Ranking global | `GET /tabla-global` | `usuarios.find().sort({nombre:1})` + orden por virtual `total` en cliente |
| Seguir suma de banco | `POST /banco/pago` | `bancos.findOneAndUpdate({}, {$inc:{total:monto}}, {upsert:true})` |
| Ajustar deuda | pago/gasto | `usuarios.findByIdAndUpdate(id, {$inc:{deuda:±monto}})` |
| Evitar deuda negativa | `POST /banco/pago` | `updateOne({_id, deuda:{$lt:0}}, {$set:{deuda:0}})` |
| Buscar récord | `GET /highscores/:juego` | `find({juego}).sort({puntuacion:-1}).limit(10)` |
| Última rifa | `GET /dojo-rifa/ultima` | `findOne().sort({createdAt:-1}).limit(1)` |

> No se usan transacciones de MongoDB (`session`), por lo que las operaciones multi-documento no son
> atómicas. En apuestas (2026-12-02) se mitigó con reclamo atómico de la resolución, `$inc` condicionado
> al saldo y rollback de los débitos ya aplicados; queda pendiente el resto de flujos.

---

## 5. Incongruencias y recomendaciones de esquema

| ID | Hallazgo | Recomendación |
|----|----------|---------------|
| DB-01 | ~~`semana` es `String`, pero `ultimas-dos-semanas` filtra con `Date` (`$gte`).~~ **Resuelto 2026-12-02:** se filtran las etiquetas `AAAA-Snn` de la semana actual y la anterior (con fallback por `createdAt`). | — |
| DB-02 | ~~`Usuario.avatar` sin `enum`.~~ **Resuelto:** el modelo valida contra el catálogo `AVATARES` (verificado por T-USU-12, 2026-12-05). | — |
| DB-03 | Sin índices en `registrosemanals(usuario,semana)` ni en `apuestas`. | **Parcial 2026-12-05:** `registrosemanals` declara el índice único parcial `conteo_dojos_unico_por_semana` y `{ apuesta: 1 }`; `apuestas` sigue sin índices. |
| DB-04 | ~~Sin cascada al borrar usuario.~~ **Resuelto 2026-12-02:** borrado lógico (`activo: false`) que conserva el historial; se bloquea si hay deuda o apuestas pendientes. | — |
| DB-05 | ~~`Banco` singleton sin garantía de unicidad.~~ **Resuelto 2026-12-05:** creación por upsert con `_id` fijo; si ya hubiera varios, se usa el más antiguo. | — |
| DB-06 | `DojoRifa.resultados.jugador` es texto libre (no referencia). | Guardar `usuarioId` además del nombre. |
| DB-07 | Operaciones multi-documento no atómicas. | **Mitigado 2026-12-05:** cada documento se actualiza de forma atómica (updates de *pipeline* con `$round` y filtros de saldo) y los flujos de conteo, apuestas y banco **compensan** los pasos ya aplicados si uno falla (probado con fallos inyectados). Riesgo residual: si el proceso muere entre dos pasos, la compensación no corre; las transacciones (`session.startTransaction()`) requieren replica set. |

---

_Fin del documento 03._
