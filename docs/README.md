# 📚 Documentación — SuperSmashInfo (Dojo Smash)

Documentación técnica generada por **ingeniería inversa** del código fuente del repositorio
`SuperSmashInfo` (backend Node.js/Express/MongoDB + app móvil Expo/React Native).

Este paquete documental es la base para **mantener, corregir y evolucionar** la aplicación.

## Índice de documentos

| # | Documento | Contenido |
|---|-----------|-----------|
| 1 | [01 — SRS](./01-SRS.md) | Especificación de Requisitos de Software (IEEE 830): alcance, actores, casos de uso, requisitos funcionales/no funcionales, reglas de negocio y criterios de aceptación. |
| 2 | [02 — Requisitos y Backlog](./02-REQUISITOS.md) | Catálogo trazable de requisitos (RF/RNF/RN), matriz de trazabilidad con el código, y backlog priorizado de cambios propuestos. |
| 3 | [03 — Base de Datos](./03-BASE-DE-DATOS.md) | Diagrama entidad-relación (Mermaid), diccionario de datos, índices, esquemas Mongoose y DDL para MongoDB. |
| 4 | [04 — Ingeniería Inversa](./04-INGENIERIA-INVERSA.md) | Arquitectura, mapa de archivos, flujos, dependencias, deuda técnica, hallazgos de seguridad y riesgos. |
| 5 | [05 — API REST](./05-API.md) | Referencia completa de endpoints (método, ruta, request, response, errores). |
| 6 | [06 — Registro de cambios](./06-CAMBIOS.md) | Bitácora de cada cambio verificado: qué, por qué, dónde y cómo se verificó. |
| 7 | [07 — Plan de pruebas](./07-PLAN-PRUEBAS.md) | Matriz de riesgos, invariantes, escenarios automáticos (`npm test`), criterios de aceptación y hallazgos QA-01…QA-13. |

## Documentos relacionados (raíz del repo)

| Documento | Contenido |
|---|---|
| [`PRUEBAS.md`](../PRUEBAS.md) | Estado de las pruebas: verificaciones automáticas (A-01…A-20, incl. `npm test` 90/90) y checklist manual pendiente (PR-01…PR-82, T-UI-01…07). |
| [`AGENTS.md`](../AGENTS.md) | Reglas permanentes del proyecto para todos los agentes. |

## Resumen ejecutivo

- **Producto:** aplicación de gestión de puntos de un grupo de amigos ("Dojo Smash") con temática
  8-bit de *Super Smash Bros*.
- **Backend:** API REST `Node.js + Express + MongoDB (Mongoose)` desplegable en Render.
- **Frontend:** app móvil multiplataforma `Expo + React Native + TypeScript` (iOS / Android / Web).
- **Dominio:** puntos por categorías (`dojos`, `pendejos`, `mimidos`, `castitontos`, `chescos`),
  conteo semanal, tabla de posiciones, apuestas/ruleta, banco de ahorro y deudas, minijuegos arcade
  con highscores y rifa del dojo.
- **Estado (2026-12-08):** 90 pruebas de integración del backend en verde (`npm test`); conteo, banco,
  apuestas, récords y rifa seguros ante peticiones simultáneas; build de EAS desbloqueada (se quitó
  `expo-av`), pendiente de confirmar en EAS. Hallazgos abiertos y pruebas de dispositivo: `04` y
  `PRUEBAS.md`.

## Cómo usar esta documentación

1. Lee **04 — Ingeniería Inversa** para entender el sistema actual y su deuda técnica.
2. Usa **03 — Base de Datos** antes de tocar los modelos (`backend/src/models/*`).
3. Usa **05 — API** como contrato al modificar rutas o el cliente (`mobile/services/api.ts`).
4. Usa **02 — Requisitos y Backlog** para planificar cambios con trazabilidad.
5. Usa **07 — Plan de pruebas** y `npm test` antes de dar un cambio por terminado.

> ⚠️ **Aviso:** esta documentación se generó leyendo el código. Donde el código difiere de la
> intención documentada en los `README`, se prioriza el comportamiento real del código y se señala
> la discrepancia.

---

_Generado el 2026-12-01; actualizado el 2026-12-08. Repositorio:_ `https://github.com/Fano117/SuperSmashInfo`.
