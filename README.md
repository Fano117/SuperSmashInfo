# SuperSmashInfo - Dojo Smash 2025

Aplicación de gestión de puntos de juego para Super Smash Bros con temática 8-bit retro.

## Estructura del Proyecto

```
repo/
│
├── backend/          # API REST con Node.js + Express + MongoDB
│   ├── package.json
│   ├── src/
│   │   ├── models/   # Modelos MongoDB
│   │   ├── routes/   # Rutas API
│   │   └── index.js  # Servidor Express
│   └── .env
│
├── mobile/           # App móvil con Expo + React Native
│   ├── package.json
│   ├── app.json
│   ├── app/          # Pantallas (tabs)
│   ├── components/   # Componentes reutilizables
│   ├── context/      # Estado global
│   ├── services/     # API services
│   └── types/        # TypeScript types
│
└── README.md
```

## Características

- Registro de conteo semanal de puntos por categoría
- Minijuego de ruleta con sistema de apuestas
- Tabla global de clasificación
- Sistema de banco y registro de pagos
- Diseño 8-bit inspirado en Super Smash Bros

## Tecnologías

### Backend
- Node.js + Express
- MongoDB + Mongoose
- API REST completa

### Mobile (Frontend)
- React Native con Expo (SDK 58)
- TypeScript
- Context API para estado global
- Fuentes pixel: Press Start 2P, VT323

## Instalación

### Requisitos Previos
- Node.js 18+
- MongoDB (local o cloud)
- Expo CLI

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Editar .env con tu conexión MongoDB
npm run dev
```

El servidor correrá en `http://localhost:3000`

### Mobile

```bash
cd mobile
npm install
npx expo start
```

Opciones:
- Presiona `i` para iOS
- Presiona `a` para Android
- Presiona `w` para web

Para generar un **APK instalable** (build en los servidores de Expo; no requiere Android Studio):

```bash
cd mobile
eas build -p android --profile preview
```

El perfil `preview` (ver [`mobile/eas.json`](./mobile/eas.json)) produce un APK de distribución
interna. `eas build --local` no funciona en Windows (requiere macOS o Linux).

## API Endpoints

> 🔒 = requiere `Authorization: Bearer <token>` (obtenido en `POST /api/auth/login`, válido 12 h).
> Todas las mutaciones están protegidas; los `GET` son públicos.

### Autenticación
- `POST /api/auth/login` - Valida la contraseña compartida y devuelve un token

### Usuarios
- `GET /api/usuarios` - Listar usuarios activos
- `GET /api/usuarios/:id` - Obtener un usuario
- 🔒 `POST /api/usuarios` - Crear usuario (reactiva si el nombre estaba eliminado)
- 🔒 `PUT /api/usuarios/:id` - Actualizar usuario
- 🔒 `PUT /api/usuarios/:id/puntos` - Ajustar puntos (delta)
- 🔒 `DELETE /api/usuarios/:id` - Eliminar usuario (borrado lógico)
- `GET /api/usuarios/:id/historial` - Historial del jugador
- 🔒 `POST /api/usuarios/:id/foto` - Subir foto (se guarda en MongoDB)
- `GET /api/usuarios/:id/foto` - Servir foto
- 🔒 `DELETE /api/usuarios/:id/foto` - Eliminar foto

### Conteo Semanal
- `GET /api/conteo-semanal` - Obtener registros
- `GET /api/conteo-semanal/ultimas-dos-semanas` - Registros de la semana actual y la anterior
- 🔒 `POST /api/conteo-semanal` - Registrar conteo individual (409 si ya hay dojos esa semana)
- 🔒 `POST /api/conteo-semanal/batch` - Registrar lote
- `GET /api/conteo-semanal/historial` - Historial agrupado por semana
- 🔒 `PUT /api/conteo-semanal/:id` - Editar registro con auditoría

### Tabla Global
- `GET /api/tabla-global` - Tabla de clasificación
- `GET /api/tabla-global/resumen` - Resumen por usuario
- `GET /api/tabla-global/exportar` - Exportar Excel

### Banco
- `GET /api/banco` - Información del banco
- 🔒 `POST /api/banco/pago` - Registrar pago o abono a deuda
- 🔒 `POST /api/banco/gasto` - Registrar gasto (genera deuda)
- `GET /api/banco/historial` - Historial de transacciones
- `GET /api/banco/usuarios` - Deudas por usuario

### Apuestas
- `GET /api/apuestas` - Listar apuestas
- `GET /api/apuestas/historial` - Apuestas resueltas (últimas 20)
- 🔒 `POST /api/apuestas` - Crear apuesta (2+ jugadores, saldo validado)
- 🔒 `POST /api/apuestas/:id/resolver` - Resolver apuesta (atómica, sin duplicados)
- 🔒 `DELETE /api/apuestas/:id` - Cancelar apuesta pendiente

### Highscores
- `GET /api/highscores` - Récord global por juego
- `GET /api/highscores/:juego` - Top 10 del juego
- `GET /api/highscores/:juego/global` - Récord global del juego
- `GET /api/highscores/:juego/usuario/:usuarioId` - Récord por usuario
- 🔒 `POST /api/highscores` - Guardar puntuación (solo si es mayor)

### Rifa del Dojo
- `GET /api/dojo-rifa` - Últimas rifas
- `GET /api/dojo-rifa/ultima` - Última rifa
- 🔒 `POST /api/dojo-rifa` - Guardar rifa terminada
- 🔒 `DELETE /api/dojo-rifa/:id` - Eliminar rifa

### Sistema
- `GET /health` - Estado del servidor

## Scripts Disponibles

```bash
# Mobile
cd mobile
npm start          # Iniciar Expo
npm run android    # Correr en Android
npm run ios        # Correr en iOS
npm run web        # Correr en web

# Backend
cd backend
npm run dev        # Servidor con nodemon
npm start          # Servidor producción
npm test           # 90 pruebas de integración (mongod temporal, no toca producción)
```

## Documentación

La documentación técnica completa (SRS, base de datos, requisitos y análisis de ingeniería inversa)
está en la carpeta [`docs/`](./docs/README.md):

- [`docs/01-SRS.md`](./docs/01-SRS.md) — Especificación de Requisitos de Software.
- [`docs/02-REQUISITOS.md`](./docs/02-REQUISITOS.md) — Requisitos, trazabilidad y backlog de cambios.
- [`docs/03-BASE-DE-DATOS.md`](./docs/03-BASE-DE-DATOS.md) — Diagrama ER y diccionario de datos.
- [`docs/04-INGENIERIA-INVERSA.md`](./docs/04-INGENIERIA-INVERSA.md) — Arquitectura, flujos y deuda técnica.
- [`docs/05-API.md`](./docs/05-API.md) — Referencia de endpoints de la API REST.
- [`docs/06-CAMBIOS.md`](./docs/06-CAMBIOS.md) — Bitácora de cambios verificados.
- [`docs/07-PLAN-PRUEBAS.md`](./docs/07-PLAN-PRUEBAS.md) — Plan de pruebas, invariantes y hallazgos QA.
- [`PRUEBAS.md`](./PRUEBAS.md) — Estado de las pruebas: verificadas y pendientes.
- [`AGENTS.md`](./AGENTS.md) — Reglas permanentes del proyecto para agentes.

## Licencia

MIT License - Uso personal
