# Auditas of Court

Videojuego web cooperativo y multijugador que gamifica el trabajo de un auditor de TI frente a ISO/IEC 27001:2022. Los jugadores auditan a **SERRANEXO Software S.A.S.** (empresa ficticia; caso: gestión de cambios de su aplicación de pedidos e inventario). Recorren sus 4 departamentos (Tecnología y TI, Seguridad de la Información, Operaciones y Gerencia General), revisan evidencias de 20 controles del Anexo A como **Cumple**, **No cumple** o **No aplica** y, entre todos, deben cubrir la auditoría antes de que se acabe el tiempo (20 minutos por defecto). El docente abre la sala, ajusta a gusto todos los parámetros de la partida y la inicia, pausa o termina. Cada jugador elige los departamentos y las tareas en el orden que quiera, pero **cada tarea se hace una sola vez**.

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
| Jugadores | `http://<IP-del-portátil>:3000` (la IP sale de `ipconfig`) |
| Facilitador | `http://localhost:3000/facilitador` (pide el PIN) |
| Proyección | `http://localhost:3000/proyeccion` (QR, mapa y cobertura, solo lectura) |

Para que los demás equipos entren, permite el puerto en el firewall (PowerShell como administrador):

```powershell
New-NetFirewallRule -DisplayName "Auditas of Court" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```

**Publicarlo en internet** (VPS, Docker, HTTPS, qué hostings no sirven): ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). Variables nuevas: `PUBLIC_URL`, `TRUST_PROXY`.

Variables de entorno opcionales: `PORT` (3000), `FACILITATOR_PIN`, `MAX_PLAYERS` (30), `MATCH_SECONDS` (1200; útil para pruebas), `RESTORE_SESSION=0` (no restaurar la última sesión sin terminar), `DATA_DIR`, `CONTENT_DIR`.

## Cómo se juega una sesión

1. El facilitador abre `/facilitador`, entra con el PIN y deja la proyección en `/proyeccion`.
2. Los estudiantes entran con su nombre oficial y esperan en la sala.
3. El facilitador lanza el **tutorial**; cada jugador hace una práctica de 30 s (sin puntos).
4. (Opcional) En la pestaña **Configuración** del panel el facilitador ajusta las reglas antes de iniciar: duración, máximo de jugadores, meta de tareas, niveles e incidentes. Solo se puede cambiar en sala y tutorial; «Valores por defecto» vuelve a las reglas del diseño.
5. Cuando están listos, **Iniciar auditoría**: 20 minutos por defecto, dificultad creciente, un incidente de emergencia cooperativo **cada 3 minutos** durante toda la partida (frecuencia configurable).
6. Al terminar (cobertura 100 %, tiempo agotado o decisión del facilitador) se muestra el informe con podio, reconocimientos y medalla del equipo.
7. El facilitador descarga el Excel (todos los resultados o solo el podio). El respaldo JSON y un Excel se guardan además en `data/sessions/`.

## Scripts

| Script | Función |
|---|---|
| `npm run dev` | Servidor (3000) y cliente con recarga (5173) |
| `npm run build` | Comprueba tipos y compila cliente y servidor |
| `npm start` | Arranca el servidor de producción |
| `npm test` | Pruebas unitarias e integración (Vitest) |
| `npm run lint` | ESLint y Prettier |
| `npm run check-tasks -- <archivos>` | Valida uno o varios archivos de tarea sin necesitar el contenido completo (también rechaza códigos técnicos en lo que lee el jugador) |
| `npm run validate:content` | Valida los JSON de `content/` (`-- --strict` exige `validated: true`) |
| `npm run content:export-review` | Genera `docs/content-review.xlsx` para revisar el contenido |
| `npm run bots -- --n 25 --fast` | Prueba de carga con bots: partida corta y rápida |
| `npm run build && npm run load-test` | Prueba de carga y concurrencia: 25 jugadores contra el servidor compilado en otro proceso, con cortes de red, envíos dobles, segunda pestaña, salidas, pausa e incidentes; verifica puntos, tareas, cobertura y Excel, y mide latencia, CPU, memoria y bucle de eventos (`-- --url https://… --pin …` para un servidor publicado) |
| `npm run bots -- --n 25 --think 7000-15000 --rest 60000-90000` | Bots con ritmo de personas: dura casi los 20 min y cubre varios incidentes. Dejar el equipo despierto mientras corre |
| `npm run clean:sessions` | Borra los datos de sesiones anteriores (contienen nombres reales) |

## Agregar contenido (sin tocar código)

- Una tarea nueva es un archivo `content/tasks/<id>.json` (ver el ejemplo en `02_GAME_DESIGN.md` §10). Debe tener al menos 8 evidencias: 3 de dificultad 1, 3 de 2 y 2 de 3. Las tareas jugables llevan `order` (1, 2, 3…): es su posición en la lista de su departamento, sin huecos ni repetidos; el incidente y la práctica no lo llevan. El control principal va primero en `controlIds`.
- Los controles se declaran en `content/controls.json`. Una tarea con varios controles necesita `controlId` en cada evidencia (salvo en `recognize`).
- Cada tarea elige una plantilla con `"template"`. Qué campos lleva cada evidencia:

| `template` | Se juega como | Campos de la evidencia (además de `id`, `text`, `difficulty`, `why`, `validated`) |
|---|---|---|
| `classify` | Cumple / No cumple / No aplica | `answer`: una de las `categories` de la tarea |
| `recognize` | Elegir el control de la situación | `options` (2 a 4 controles) y `answer` (uno de ellos) |
| `matrix` | Unir situaciones con controles | `rows` (`id`, `label`), `options` y `answer` = `fila:control;fila:control` |
| `table_review` | Marcar las filas que no cumplen | `table` (`columns`, `rows` con `id` y `cells`) y `answer` = ids separados por coma |
| `hotspots` | Marcar los objetos con problema | `spots` (`id`, `kind`, `name`, `detail`) y `answer` = ids separados por coma |
| `sequence` | Ordenar los pasos de una auditoría (o de un proceso de control) | `steps` **en el orden correcto** y `answer` = ids unidos con `>` |

  El detalle y las reglas de validación están en `documentation/04_TECHNICAL_GUIDELINES.md` §12.1. Los tipos de objeto de `hotspots` (`kind`) son: `screen`, `note`, `paper`, `usb`, `door`, `cabinet`, `badge`, `camera`, `laptop` y `server`.
- Todo contenido nuevo nace con `"validated": false`; se revisa contra ISO/IEC 27002:2022 (`npm run content:export-review`) y se marca `true`. El contenido actual está validado: ver `docs/VALIDACION_CONTENIDO.md`.
- Ejecuta `npm run validate:content` y reinicia el servidor.

## Estructura

```
shared/      tipos, constantes de reglas y esquemas zod (usados por cliente y servidor)
server/      Express + Socket.IO; lógica pura en src/game, sala en src/room, Excel en src/export
client/      React + Vite; pantallas en src/screens, plantillas de minijuego en src/templates
content/     departamentos, controles, NPC y tareas (JSON)
scripts/     validación de contenido, exportación para revisión, bots y limpieza
documentation/  documentos de diseño y notas de implementación
docs/        guías de despliegue y validación del contenido, licencias de recursos
data/sessions/  respaldos y Excel de cada sesión (no se versionan)
```

## Licencias

Solo software libre. Fuentes (`@fontsource`, SIL OFL), React, Vite, Zustand, dnd-kit, Socket.IO, Express, zod, exceljs y qrcode (MIT). Los efectos de sonido se generan en el navegador con Web Audio y los sprites son figuras de código. Ver [docs/ASSETS_LICENSES.md](docs/ASSETS_LICENSES.md).
