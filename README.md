# Auditas of Court

Videojuego web **individual** que gamifica el trabajo de un auditor de TI frente a ISO/IEC 27001:2022. Cada persona audita sola a **SERRANEXO Software S.A.S.** (empresa ficticia; caso: gestión de cambios de su aplicación de pedidos e inventario): elige libremente entre 4 departamentos, investiga casos de 20 controles del Anexo A, decide y redacta sus hallazgos. El docente ve el avance de cada estudiante y descarga los resultados en Excel.

- **Casos para razonar:** cada tarea trae casos con una situación general. La persona puede solicitar registros de la empresa (máximo 2 por caso), decide (cumple, no cumple o no aplica) y redacta su hallazgo; después lo compara con un hallazgo modelo y se autoevalúa con criterios.
- **Libertad y progreso:** cualquier departamento y cualquier tarea, en cualquier orden; cada tarea se hace **una sola vez** y el avance de cada persona queda registrado.
- **No conformidades:** cada tarea con errores registra una **menor** o **mayor**; restan puntos, pesan en la medalla y definen el dictamen final. Ver `documentation/06_IMPLEMENTATION_NOTES.md`, decisiones 19 y 20.

El nombre del juego vive en un solo lugar: `GAME_NAME` en [shared/src/constants.ts](shared/src/constants.ts).

La documentación de diseño está en [documentation/](documentation/). Las decisiones tomadas durante la implementación y el estado de cada criterio de aceptación están en [documentation/06_IMPLEMENTATION_NOTES.md](documentation/06_IMPLEMENTATION_NOTES.md).

## Arranque rápido (Windows)

Requisitos: Node.js 22 o superior (`winget install OpenJS.NodeJS.LTS`).

```powershell
npm install
npm run validate:content
npm run build
$env:FACILITATOR_PIN = "1234"   # opcional: si no se define, se genera uno al azar
npm start
```

La consola muestra las direcciones:

| Quién | Dirección |
|---|---|
| Estudiantes | `http://<IP-del-portátil>:3000` (la IP sale de `ipconfig`) |
| Docente | `http://localhost:3000/facilitador` (pide el PIN) |
| Proyección | `http://localhost:3000/proyeccion` (QR y avance de cada estudiante) |

Para que los demás equipos entren, permite el puerto en el firewall (PowerShell como administrador):

```powershell
New-NetFirewallRule -DisplayName "Auditas of Court" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```

**Publicarlo en internet** (VPS, Docker, HTTPS, qué hostings no sirven): ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). Variables nuevas: `PUBLIC_URL`, `TRUST_PROXY`.

Variables de entorno opcionales: `PORT` (3000), `FACILITATOR_PIN`, `MAX_PLAYERS` (60 auditorías simultáneas), `MATCH_SECONDS` (2700, es decir 45 min; útil para pruebas), `RESTORE_SESSION=0` (no restaurar las auditorías guardadas), `DATA_DIR`, `CONTENT_DIR`.

## Cómo se usa en clase

1. El docente abre `/facilitador` con el PIN, puede ajustar la **Configuración** (duración, niveles, incidentes) y deja la proyección en `/proyeccion` con el QR.
2. Cada estudiante entra con su nombre oficial desde su propio dispositivo, ve el tutorial, hace una práctica (sin puntos) y pulsa **Iniciar auditoría** cuando quiera. El reloj es solo suyo (45 minutos por defecto).
3. Juega a su ritmo: elige departamento y tarea, investiga, decide, redacta y se autoevalúa. Aparece un incidente individual (publicación sin aprobación) a los 15 y a los 31 minutos.
4. Al terminar (20 tareas hechas, tiempo agotado o cuando decida) ve su informe: puntos, decisiones correctas, razonamiento, no conformidades, dictamen y medalla.
5. El docente ve cómo va cada estudiante y descarga el Excel con todos (**Resultados**, **Detalle** con el hallazgo de cada uno, **Controles** y **No conformidades**). «Terminar todas» cierra las auditorías en curso y «Borrar resultados» elimina todo del servidor. Los respaldos de cada auditoría se guardan en `data/sessions/`.

## Scripts

| Script | Función |
|---|---|
| `npm run dev` | Servidor (3000) y cliente con recarga (5173) |
| `npm run build` | Comprueba tipos y compila cliente y servidor |
| `npm start` | Arranca el servidor de producción |
| `npm test` | Pruebas unitarias e integración (Vitest) |
| `npm run lint` | ESLint y Prettier |
| `npm run check-tasks -- <archivos>` | Valida uno o varios archivos de tarea sin necesitar el contenido completo |
| `npm run validate:content` | Valida los JSON de `content/` (`-- --strict` exige `validated: true`) |
| `npm run content:export-review` | Genera `docs/content-review.xlsx` para revisar el contenido |
| `npm run bots -- --n 25 --fast` | Prueba de carga: 25 bots, cada uno con su auditoría, a toda velocidad |
| `npm run bots -- --n 25 --seconds 600 --think 4000-9000 --rest 3000-8000` | Bots con ritmo de personas durante 10 minutos (cubre un incidente). Dejar el equipo despierto mientras corre |
| `npm run clean:sessions` | Borra los datos de sesiones anteriores (contienen nombres reales) |

## Agregar contenido (sin tocar código)

- Una tarea nueva es un archivo `content/tasks/<id>.json`. Cada tarea es de **un control** (`controlIds` con uno solo) y trae un banco de **al menos 4 casos** (se recomiendan 5) con al menos uno de dificultad 1, uno de 2 y uno de 3; al jugarla se sortean 2 o 3 según el nivel.
- Los controles se declaran en `content/controls.json`. Todas las tareas usan `"template": "case"`.
- Campos de cada caso (`evidences`):

| Campo | Qué es |
|---|---|
| `id`, `difficulty` (1 a 3), `validated` | Identificador único en todo el proyecto, dificultad y si ya se revisó |
| `text` | La situación, en términos **generales** (el dato decisivo no va aquí) |
| `records` | 3 o 4 registros de la empresa (`id`, `name`, `detail`); `key: true` en 1 o 2: los que aportan el hecho decisivo. Se pueden consultar 2 por caso |
| `answer` | `conformidad`, `no_conformidad` o `no_aplica` (se califica sola) |
| `why` | Por qué esa es la decisión |
| `criteria` | 2 a 4 criterios de una buena redacción, para la autoevaluación |
| `model` | Hallazgo modelo (qué se encontró, por qué importa y qué se recomienda) |

- Todo contenido nuevo nace con `"validated": false`; se revisa contra ISO/IEC 27002:2022 (`npm run content:export-review`) y se marca `true`. Ver `docs/VALIDACION_CONTENIDO.md`.
- Ejecuta `npm run check-tasks -- content/tasks/<archivo>.json` mientras lo escribes, `npm run validate:content` al terminar y reinicia el servidor.

## Estructura

```
shared/      tipos, constantes de reglas y esquemas zod (usados por cliente y servidor)
server/      Express + Socket.IO; lógica pura en src/game, una sala por estudiante y el concentrador en src/room, Excel y respaldos en src/export
client/      React + Vite; pantallas en src/screens, el caso (investigar, decidir y redactar) en src/components/CaseView.tsx
content/     departamentos, controles, NPC y tareas (JSON)
scripts/     validación de contenido, exportación para revisión, bots y limpieza
documentation/  documentos de diseño y notas de implementación
docs/        guías de despliegue y validación del contenido, licencias de recursos
data/sessions/  respaldos y Excel de cada sesión (no se versionan)
```

## Licencias

Solo software libre. Fuentes (`@fontsource`, SIL OFL), React, Vite, Zustand, Socket.IO, Express, zod, exceljs y qrcode (MIT). Los efectos de sonido se generan en el navegador con Web Audio y los sprites son figuras de código. Ver [docs/ASSETS_LICENSES.md](docs/ASSETS_LICENSES.md).
