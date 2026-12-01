# 06 — Registro de cambios verificados

Bitácora de **todos los cambios** aplicados al proyecto. Cada entrada documenta **qué** cambió,
**por qué**, **dónde** y **cómo se verificó**, cumpliendo la regla obligatoria de `AGENTS.md`.

> Orden: **el más reciente primero**.

---

## 2026-12-01 — Corrección de errores de lint y typecheck

**Tipo:** corrección (calidad de código)
**Motivo:** `npm run lint` y `npx tsc --noEmit` fallaban en `main` (`63bf6c1`), impidiendo usar el
typecheck como puerta de calidad y dejando falsos positivos en el diagnóstico.

### Cambios

| Archivo | Línea | Antes | Después | Por qué |
|---|---|---|---|---|
| `mobile/app/(tabs)/banco.tsx` | 367 | `<Text ...>Yoshi's House</Text>` | `<Text ...>{"Yoshi's House"}</Text>` | La regla `react/no-unescaped-entities` exige escapar apóstrofos en JSX. |
| `mobile/components/Ruleta.tsx` | 271 | `onPress={shakeEnabled ? undefined : girar}` | `onPress={() => { if (!shakeEnabled) girar(); }}` | `SmashButton.onPress` es obligatorio (`() => void`); pasar `undefined` rompía el typecheck. |

### Impacto en comportamiento

- **Ninguno funcional.** Ambas correcciones son equivalentes en ejecución:
  - El texto se sigue mostrando igual (`Yoshi's House`).
  - El botón de la ruleta sigue deshabilitado con `shakeEnabled` y ejecuta `girar()` en caso contrario.
- Se elimina el único **error** de ESLint y el único **error** de TypeScript del proyecto.

### Verificación realizada

```text
cd mobile && npm run lint   →  15 problems (0 errors, 15 warnings)
cd mobile && npx tsc --noEmit →  TSC_EXIT=0 (sin errores)
```

> Los 15 warnings restantes son preexistentes (`no-unused-vars` y `react-hooks/exhaustive-deps`) y no
> bloquean la compilación. Quedan como candidatos de limpieza futura (ver `02-REQUISITOS.md`, B-21).

---

## 2026-12-01 — Ajuste del mapa de PacMan

**Tipo:** ajuste de contenido (juego)
**Archivo:** `mobile/components/games/PacManGame.tsx`
**Cambio:** en el mapa del nivel se pasa de dos fantasmas (`G.G`) a tres (`GGG`).
**Motivo:** ajuste de dificultad del nivel.
**Verificación:** lint y typecheck sin errores asociados a este archivo.

---

## 2026-12-01 — Reglas de proyecto y agente arquitecto

**Tipo:** tooling / documentación de proceso

| Archivo | Contenido |
|---|---|
| `AGENTS.md` | Instrucciones persistentes para todos los agentes (stack, convenciones, reglas de negocio, seguridad, UX y **regla de documentar cada cambio verificado**). |
| `.opencode/agents/arquitecto-supersmash.md` | Subagente senior del proyecto: conoce `docs/`, aplica buenas prácticas, seguridad y UX/UI. |

**Motivo:** que cualquier agente (principal o subagente) implemente cambios coherentes con el
proyecto y mantenga la documentación sincronizada.
**Verificación:** OpenCode carga `AGENTS.md` automáticamente y detecta el agente en caliente.

---

## 2026-12-01 — Documentación inicial por ingeniería inversa

**Tipo:** documentación

| Documento | Contenido |
|---|---|
| `docs/README.md` | Índice y resumen ejecutivo. |
| `docs/01-SRS.md` | Especificación de requisitos (IEEE 830 adaptado). |
| `docs/02-REQUISITOS.md` | Catálogo RF/RNF/RN, trazabilidad y backlog P0–P3. |
| `docs/03-BASE-DE-DATOS.md` | ERD (Mermaid), diccionario de datos, índices y DDL. |
| `docs/04-INGENIERIA-INVERSA.md` | Arquitectura, flujos, deuda técnica y hallazgos `H-01`…`H-26`. |
| `docs/05-API.md` | Referencia completa de endpoints. |

**Motivo:** base documental para mantener y evolucionar la aplicación.
**Verificación:** contrastado contra el código fuente de `backend/src` y `mobile/` (el código es la
fuente de verdad).

---

## Plantilla para nuevas entradas

```md
## AAAA-MM-DD — Título breve

**Tipo:** funcionalidad | corrección | cambio de esquema | UX | seguridad | tooling
**Motivo:** por qué se hizo.

### Cambios
| Archivo | Qué cambió |
|---|---|

### Impacto
- ...

### Verificación
```text
comandos ejecutados y resultado real
```
```

---

_Fin del documento 06._
