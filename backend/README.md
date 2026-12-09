# SuperSmashInfo Backend

API REST para la gestión de puntos de juego de Super Smash Bros.

## 🚀 Instalación

```bash
npm install
```

## ⚙️ Configuración

Copia el archivo de ejemplo y configura las variables de entorno:

```bash
cp .env.example .env
```

Edita `.env` con tu configuración:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017/supersmashinfo
NODE_ENV=development

# Autenticación de operaciones sensibles (obligatorio)
APP_PASSWORD=tu-contraseña-compartida
AUTH_SECRET=un-secreto-largo-y-aleatorio
```

Genera el secreto con:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> Sin `APP_PASSWORD` y `AUTH_SECRET`, las rutas protegidas responden `503` y la app no podrá
> guardar conteos, pagos ni apuestas.

> Opcional: `DOJO_TIMEZONE` (por defecto `America/Mexico_City`) fija la zona horaria con la que se
> calcula la semana del Dojo.

## 🧪 Pruebas

```bash
npm test
```

Lanza un `mongod` temporal en un puerto libre (necesita MongoDB instalado), crea una base aislada y la
borra al terminar; **no usa `.env` ni la base de producción**. Para usar otro Mongo:
`TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test`. Detalle en `docs/07-PLAN-PRUEBAS.md`.

## 🗄️ Base de Datos

### Inicializar usuarios y banco

```bash
npm run seed
```

Este comando creará:
- 4 usuarios iniciales: CHINO, M.N, M.B, FANO
- Banco con saldo inicial de $0

## 🏃 Ejecutar

### Modo desarrollo (con auto-reload)
```bash
npm run dev
```

### Modo producción
```bash
npm start
```

El servidor estará disponible en `http://localhost:3000`

## 📡 API Endpoints

### Health Check
- `GET /health` - Estado del servidor

### Autenticación
- `POST /api/auth/login` - Valida `APP_PASSWORD` y devuelve un token (12 h)

> Las rutas marcadas con 🔒 exigen `Authorization: Bearer <token>`.

### Usuarios
- `GET /api/usuarios` - Listar todos los usuarios
- `GET /api/usuarios/:id` - Obtener usuario por ID
- `POST /api/usuarios` - Crear nuevo usuario
- `PUT /api/usuarios/:id` - Actualizar usuario
- `PUT /api/usuarios/:id/puntos` - Actualizar puntos del usuario
- `DELETE /api/usuarios/:id` - Eliminar usuario
- `GET /api/usuarios/:id/historial` - Historial del usuario
- 🔒 `POST /api/usuarios/:id/foto` - Subir foto de perfil (se guarda en MongoDB)
- `GET /api/usuarios/:id/foto` - Servir foto de perfil
- 🔒 `DELETE /api/usuarios/:id/foto` - Eliminar foto de perfil

### Conteo Semanal
- `GET /api/conteo-semanal` - Obtener todos los registros
- `GET /api/conteo-semanal/ultimas-dos-semanas` - Últimas 2 semanas
- 🔒 `POST /api/conteo-semanal` - Registrar conteo individual
- 🔒 `POST /api/conteo-semanal/batch` - Registrar conteo por lotes
- `GET /api/conteo-semanal/historial` - Historial completo agrupado
- 🔒 `PUT /api/conteo-semanal/:id` - Editar registro (con auditoría)

### Tabla Global
- `GET /api/tabla-global` - Obtener tabla de clasificación
- `GET /api/tabla-global/resumen` - Resumen de usuarios
- `GET /api/tabla-global/exportar` - Exportar a Excel

### Banco
- `GET /api/banco` - Obtener información del banco
- 🔒 `POST /api/banco/pago` - Registrar pago o abono a deuda
- 🔒 `POST /api/banco/gasto` - Registrar gasto (genera deuda)
- `GET /api/banco/historial` - Historial de transacciones
- `GET /api/banco/usuarios` - Deudas por usuario

### Apuestas
- `GET /api/apuestas` - Listar apuestas
- `GET /api/apuestas/historial` - Historial de apuestas
- 🔒 `POST /api/apuestas` - Crear nueva apuesta
- 🔒 `POST /api/apuestas/:id/resolver` - Resolver apuesta
- 🔒 `DELETE /api/apuestas/:id` - Cancelar apuesta

### Highscores
- `GET /api/highscores` - Récord global por juego
- `GET /api/highscores/:juego` - Top 10 del juego
- `GET /api/highscores/:juego/global` - Récord global
- `GET /api/highscores/:juego/usuario/:usuarioId` - Récord por usuario
- 🔒 `POST /api/highscores` - Guardar puntuación (solo si es mayor)

### Rifa del Dojo
- `GET /api/dojo-rifa` - Últimas rifas
- `GET /api/dojo-rifa/ultima` - Última rifa
- 🔒 `POST /api/dojo-rifa` - Guardar rifa terminada
- 🔒 `DELETE /api/dojo-rifa/:id` - Eliminar rifa

## 📊 Modelos de Datos

### Usuario
```javascript
{
  nombre: String,
  dojos: Number,
  pendejos: Number,
  mimidos: Number,
  castitontos: Number,
  chescos: Number,
  deuda: Number,
  total: Number (virtual)
}
```

### Banco
```javascript
{
  total: Number
}
```

### RegistroSemanal
```javascript
{
  usuario: ObjectId,
  semana: String,              // AAAA-Snn (lunes a domingo desde el primer lunes de enero)
  origen: 'conteo' | 'apuesta',
  apuesta: ObjectId,           // solo si origen = 'apuesta'
  rol: 'ganador' | 'perdedor', // solo si origen = 'apuesta'
  detalle: String,             // texto legible para el historial
  dojos: Number,
  pendejos: Number,
  mimidos: Number,
  castitontos: Number,
  chescos: Number,
  historialModificaciones: Array
}
```

### Transaccion
```javascript
{
  usuario: ObjectId,
  monto: Number,
  tipo: 'pago' | 'retiro',
  descripcion: String
}
```

### Apuesta
```javascript
{
  participantes: [ObjectId],
  tipoPunto: 'dojos' | 'pendejos' | 'chescos' | 'mimidos' | 'castitontos',
  cantidad: Number,
  semana: String,
  ganador: ObjectId,
  estado: 'pendiente' | 'resuelta' | 'cancelada',
  cambios: [{ usuario: ObjectId, delta: Number, rol: String }]
}
```

## 🛠️ Tecnologías

- **Express**: Framework web
- **MongoDB**: Base de datos NoSQL
- **Mongoose**: ODM para MongoDB
- **CORS**: Cross-Origin Resource Sharing
- **XLSX**: Exportación de Excel
- **Express Validator**: declarada, pero aún **sin uso** (H-09); la validación es explícita en las rutas.

## 📝 Notas

- El servidor usa CORS abierto (`cors()`) para permitir peticiones desde el frontend; en producción
  conviene restringirlo con una allowlist (H-03).
- Todos los errores se manejan con middleware centralizado
- Los puntos soportan decimales y negativos
- Las transacciones del banco están auditadas con timestamps
