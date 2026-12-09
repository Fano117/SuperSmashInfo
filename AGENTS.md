# Instrucciones del proyecto — SuperSmashInfo (Dojo Smash)

Guía persistente para **todos los agentes** que trabajen en este repositorio. Léela antes de
implementar, corregir o revisar.

## Contexto

Aplicación de gestión de puntos de un grupo ("Dojo Smash") con temática 8-bit:

- **Backend** (`backend/`): API REST con **Node.js + Express 4 + Mongoose 8 + MongoDB**.
- **Frontend** (`mobile/`): app **Expo SDK 58 + React Native 0.88 + React 19 + TypeScript** (estricto).
- **Base de datos**: MongoDB (base única), sin migraciones formales.
- **Documentación viva**: `docs/` (generada por ingeniería inversa).

## Comandos

```bash
# Backend
cd backend && npm install
npm run dev      # nodemon
npm start        # producción
npm run seed     # datos iniciales (limpia usuarios y banco)
npm test         # 90 pruebas de integración (mongod temporal aislado)

# Mobile
cd mobile && npm install
npm start        # Expo
npm run android | npm run ios | npm run web
npm run lint     # ESLint (eslint-config-expo)

# Verificación de tipos
cd mobile && npx tsc --noEmit
```

## 📌 Regla obligatoria: documentar cada cambio verificado

> **Todo cambio, una vez implementado y verificado por el propio agente, DEBE quedar registrado en
> la documentación de `docs/`. Un cambio no está terminado hasta que su documentación está
> actualizada.** Esto aplica a funcionalidades nuevas, correcciones de bugs, cambios de esquema,
> endpoints, reglas de negocio y mejoras de UX relevantes.

Documentos y qué actualizar:

| Documento | Cuándo actualizarlo |
|---|---|
| `docs/01-SRS.md` | Cambia el comportamiento, el alcance, un caso de uso o un criterio de aceptación. |
| `docs/02-REQUISITOS.md` | Cambia un RF/RNF/RN, se cierra un ítem del backlog o cambia su estado. |
| `docs/03-BASE-DE-DATOS.md` | Cambian modelos, campos, índices, validaciones o el DDL. |
| `docs/04-INGENIERIA-INVERSA.md` | Cambia la arquitectura/flujo o se corrige un hallazgo `H-xx`. |
| `docs/05-API.md` | Cambia un endpoint, request, response, error o código de estado. |
| `docs/06-CAMBIOS.md` | **Siempre**: añade una entrada con qué cambió, por qué, archivos y verificación. |
| `docs/README.md` | Cambia la estructura documental o el resumen ejecutivo. |

Reglas de registro:

1. Actualiza la documentación **en el mismo cambio** (no la dejes para después).
2. Describe **qué** cambió, **por qué**, **dónde** (archivos/endpoints) y **cómo se verificó**.
3. Si corriges un hallazgo (`H-01`…`H-33`) o un ítem del backlog (`B-01`…`B-28`), marca su nuevo
   estado en `docs/02-REQUISITOS.md` y `docs/04-INGENIERIA-INVERSA.md`.
4. Si el código y la documentación se contradicen, **gana el código**: corrige la documentación.
5. Mantén el estilo y los diagramas Mermaid existentes.
6. No dupliques información: enlaza al documento correcto.

## Arquitectura y convenciones

### Backend
- Modelos en `backend/src/models/*` (exportados en `models/index.js`).
- Rutas en `backend/src/routes/*`, montadas en `routes/index.js` bajo `/api`.
- Arranque: `backend/src/index.js` (env + Mongo + `listen`); la app Express (CORS, JSON, estáticos
  `/uploads`, error handler) vive en `backend/src/app.js`.
- Pruebas: `cd backend && npm test` (`node:test` + `mongod` temporal; nunca la base de producción).
- Usa `async/await` + `try/catch`; valida entradas (`express-validator` ya está instalado).
- Operaciones de saldo/contadores con **`$inc`/`findOneAndUpdate`** (atómico). Evita
  `doc.x += n; save()` en flujos concurrentes.
- Nunca hardcodees secretos: usa variables de entorno (`PORT`, `MONGODB_URI`, `NODE_ENV`).

### Frontend
- Imports con alias `@/*` → raíz de `mobile/`.
- Pantallas en `mobile/app/(tabs)/*`; navegación con `expo-router` (`app/(tabs)/_layout.tsx`).
- Estado global en `mobile/context/AppContext.tsx`; despertar servidor en `ServerWakeContext.tsx`.
- **Todas** las llamadas HTTP pasan por `mobile/services/api.ts` (`fetchApi<T>`). No disperses
  `fetch()` en pantallas.
- Tipos de dominio en `mobile/types/index.ts`. No hay tipos compartidos con el backend: al cambiar un
  modelo actualiza `types/index.ts`, `services/api.ts` y la pantalla.
- Componentes reutilizables en `mobile/components/`; tema en `constants/theme.ts` y
  `constants/smashTheme.ts`; fuentes `Press Start 2P` y `VT323`.
- TypeScript estricto: evita `any`; tipa props, API y estados. Maneja **loading / empty / error**.

## Reglas de negocio (fuente de verdad)

- **Total** = `dojos − pendejos − mimidos − castitontos`; `chescos` es neutral. No dupliques el
  cálculo (hoy está en el virtual `Usuario.total` y en `tabla.tsx`; unifícalo si tocas el tema).
- **Semana** = `AAAA-Snn` (String), de **lunes a domingo contada desde el primer lunes de enero**. Un
  jugador no registra `dojos > 0` dos veces por semana; la semana se detecta por la fecha, no contando
  7 días exactos.
- **Conteo por lote**: solo jugadores con algún valor ≠ 0; actualiza registro y totales.
- **Edición histórica**: guarda `historialModificaciones` y ajusta el usuario por la diferencia.
- **Apuestas**: ganador `+cantidad × nºPerdedores`; perdedores `−cantidad` (validar saldo).
- **Banco**: pago suma; pago de deuda reduce deuda (mín. 0); gasto resta banco y suma deuda.
- **Highscores**: único por `(juego, usuario)`; solo sube si es mayor.
- **Rifa**: una cosa asignada queda no disponible hasta reiniciar.

## Seguridad

- No hardcodear contraseñas/claves. La contraseña se valida en el backend (`APP_PASSWORD`) y el
  cliente solo conserva un token temporal en memoria (H-01 resuelto).
- La API no tiene cuentas por jugador: no confíes en la validación del cliente. **Toda** mutación
  (`POST`/`PUT`/`DELETE`) debe llevar `requireAuth`; solo los `GET` pueden ser públicos (H-02 resuelto).
- Valida y sanea toda entrada del servidor (tipos, rangos, `ObjectId`, enums).
- Uploads: restringe MIME/extensión y tamaño (≤ 5 MB); nombres generados.
- CORS: no lo dejes abierto en producción (allowlist).
- No leas ni imprimas `.env`; no lo commitees.
- No filtres stacks ni detalles internos en producción.
- Valida saldos antes de restar; evita deuda/puntos negativos salvo regla explícita.

## UX/UI

- Mantén la estética 8-bit y reutiliza `SmashButton`, `SmashCard`, `SmashColors`, `SmashSpacing`.
- Un objetivo por pantalla; jerarquía clara; acciones primarias destacadas.
- Estados explícitos (loading, vacío, error con reintento, éxito).
- `Alert` solo para confirmaciones destructivas o errores; para lo demás, feedback en pantalla.
- Accesibilidad: áreas táctiles ≥ 44×44, contraste, etiquetas, no depender solo del color.
- Microcopy en español, corto y claro. Confirma acciones destructivas y explica la consecuencia.

## Flujo de trabajo

1. **Entender** el objetivo y localizar requisito (RF/RN) y archivos implicados.
2. **Leer** `docs/` y el código tocado; detectar riesgos y hallazgos relacionados.
3. **Plan mínimo**; si hay ambigüedad real, preguntar antes de implementar.
4. **Implementar** respetando las convenciones y sin romper el contrato de API.
5. **Propagar** tipos (`types/index.ts`), servicio (`services/api.ts`), e índices/DDL si aplica.
6. **Verificar**: `npm run lint`, `npx tsc --noEmit` y prueba manual del flujo. Sé honesto con lo que
   no pudiste verificar: lo que requiera dispositivo/emulador se anota como **pendiente en
   `PRUEBAS.md`** (marca `⬜`), no se declara como validado.
7. **Documentar (obligatorio)**: actualizar `docs/` según la tabla anterior y registrar la
   verificación realizada.
8. **Revisar**: busca secretos, `any`, duplicación, falta de estados y regresiones.
9. **Resumir**: qué cambió, por qué, archivos, cómo probarlo y riesgos.

## Definición de "Hecho"

Un cambio está terminado cuando:

1. Cumple el requisito o criterio de aceptación.
2. Respeta contratos y convenciones.
3. No introduce secretos, `any` innecesarios ni lógica duplicada.
4. Tiene estados loading/empty/error y microcopy claro (si es UI).
5. Se actualizaron tipos y `services/api.ts` cuando aplica.
6. Pasó lint/typecheck (o se documentó por qué no) y se validó el flujo.
7. **La documentación en `docs/` quedó actualizada con el cambio y su verificación.**
