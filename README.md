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
- React Native con Expo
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

## API Endpoints

### Usuarios
- `GET /api/usuarios` - Listar usuarios activos
- `POST /api/usuarios` - Crear usuario (reactiva si el nombre estaba eliminado)
- `PUT /api/usuarios/:id/puntos` - Actualizar puntos
- `DELETE /api/usuarios/:id` - Eliminar usuario (borrado lógico)
- `POST /api/usuarios/:id/foto` - Subir foto (se guarda en MongoDB)
- `GET /api/usuarios/:id/foto` - Servir foto
- `DELETE /api/usuarios/:id/foto` - Eliminar foto

### Conteo Semanal
- `GET /api/conteo-semanal` - Obtener registros
- `POST /api/conteo-semanal/batch` - Registrar lote

### Tabla Global
- `GET /api/tabla-global` - Tabla de clasificación
- `GET /api/tabla-global/exportar` - Exportar Excel

### Banco
- `GET /api/banco` - Total del banco
- `POST /api/banco/pago` - Registrar pago
- `GET /api/banco/usuarios` - Deudas por usuario

### Apuestas
- `GET /api/apuestas` - Listar apuestas
- `GET /api/apuestas/historial` - Apuestas resueltas (últimas 20)
- `POST /api/apuestas` - Crear apuesta (2+ jugadores, saldo validado)
- `POST /api/apuestas/:id/resolver` - Resolver apuesta (atómica, sin duplicados)
- `DELETE /api/apuestas/:id` - Cancelar apuesta pendiente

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
```

## Documentación

La documentación técnica completa (SRS, base de datos, requisitos y análisis de ingeniería inversa)
está en la carpeta [`docs/`](./docs/README.md):

- [`docs/01-SRS.md`](./docs/01-SRS.md) — Especificación de Requisitos de Software.
- [`docs/02-REQUISITOS.md`](./docs/02-REQUISITOS.md) — Requisitos, trazabilidad y backlog de cambios.
- [`docs/03-BASE-DE-DATOS.md`](./docs/03-BASE-DE-DATOS.md) — Diagrama ER y diccionario de datos.
- [`docs/04-INGENIERIA-INVERSA.md`](./docs/04-INGENIERIA-INVERSA.md) — Arquitectura, flujos y deuda técnica.
- [`docs/05-API.md`](./docs/05-API.md) — Referencia de endpoints de la API REST.
- [`PRUEBAS.md`](./PRUEBAS.md) — Estado de las pruebas: verificadas y pendientes.

## Licencia

MIT License - Uso personal
