# 04. TECHNICAL_GUIDELINES: Lineamientos técnicos

Los nombres técnicos van en inglés; los textos visibles, en español.

## 1. Requisitos

### 1.1 Funcionales
| Id | Requisito |
|---|---|
| RF-01 | El jugador entra con su nombre oficial desde el navegador, sin cuenta |
| RF-02 | Hay una única sala por servidor, con hasta 30 jugadores (diseño para 25) |
| RF-03 | El facilitador, con PIN, controla las fases: tutorial, inicio, pausa y fin |
| RF-04 | Flujo: LOBBY, TUTORIAL, PRACTICE, READY, PLAYING, ENDED |
| RF-05 | El jugador entra a un departamento (clic) y elige una tarea de la lista |
| RF-06 | El servidor entrega una tarea con evidencias sorteadas del banco, sin las respuestas |
| RF-07 | El jugador envía sus respuestas una sola vez; el servidor califica y devuelve el resultado con las respuestas y el motivo |
| RF-08 | El servidor calcula puntos, nivel, cobertura por departamento y cobertura total |
| RF-09 | Incidentes de emergencia recurrentes (cada 3 minutos por defecto) con bono de cobertura |
| RF-10 | La partida termina por cobertura 100 %, tiempo agotado o decisión del facilitador |
| RF-11 | Informe final: estado, medalla, podio, reconocimientos, precisión por departamento y controles más fallados |
| RF-12 | Exportación a Excel (.xlsx): todos los resultados o solo el podio |
| RF-13 | Reconexión automática con el mismo navegador |
| RF-14 | Pantalla de proyección en solo lectura |
| RF-15 | Contenido cargado desde archivos JSON, validado al arrancar |
| RF-16 | Sonidos con botón de silencio |

### 1.2 No funcionales
| Id | Requisito |
|---|---|
| RNF-01 | Funciona en red local sin internet (fuentes y recursos en local) |
| RNF-02 | 25 clientes simultáneos durante 20 minutos sin degradación |
| RNF-03 | Actualización de cobertura en menos de 1 s; apertura de tarea en menos de 500 ms (LAN) |
| RNF-04 | Solo software libre; sin costo de licencias ni de servicios |
| RNF-05 | Respuestas correctas nunca viajan al cliente antes de enviar la tarea |
| RNF-06 | Todo el texto visible en español |
| RNF-07 | Arranque con un solo comando en Windows |
| RNF-08 | Código en TypeScript con tipos compartidos entre cliente y servidor |

## 2. Arquitectura general

Una sola aplicación Node.js que sirve el cliente ya compilado y la API de tiempo real. El servidor es la **autoridad** de la partida y mantiene el estado en memoria.

```
Navegadores (jugadores, facilitador, proyección)
        |  HTTP (archivos estáticos)  +  WebSocket (Socket.IO)
        v
Servidor Node.js (puerto 3000)
  - Room (única): estado, reloj, fases
  - Game logic: sorteo, calificación, puntos, cobertura, incidentes
  - Content loader: JSON validados con zod
  - Exporter: Excel (.xlsx) y respaldo JSON de la sesión
        |
        v
Disco local: content/ (lectura)   data/sessions/ (escritura al terminar)
```

Principios:
1. **El cliente solo muestra y envía intenciones.** Nunca calcula puntos ni conoce respuestas.
2. **Un reloj, el del servidor.** Los clientes reciben `endsAt` y muestran la cuenta atrás; no deciden cuándo termina nada.
3. **Escalabilidad prevista:** la lógica se escribe en una clase `Room` con `roomId`, aunque en el MVP solo exista una. Esto permite añadir salas sin reescribir.
4. **Sin base de datos.** Al terminar, la sesión se guarda como JSON y como Excel en `data/sessions/`.

## 3. Tecnologías (todas libres)

| Capa | Tecnología | Licencia | Motivo |
|---|---|---|---|
| Entorno | Node.js LTS (22 o superior) | MIT | Un solo lenguaje en cliente y servidor |
| Lenguaje | TypeScript | Apache-2.0 | Tipos compartidos |
| Cliente | React + Vite | MIT | Componentes por plantilla de minijuego y compilación rápida |
| Estado del cliente | Zustand | MIT | Simple y ligero |
| Arrastrar y soltar | @dnd-kit/core | MIT | Accesible y con soporte de teclado |
| Audio | howler | MIT | Control de volumen y silencio |
| Servidor | Express + Socket.IO | MIT | Estático + tiempo real con reconexión |
| Validación | zod | MIT | Valida el JSON de contenido y los mensajes |
| Excel | exceljs | MIT | Genera .xlsx en servidor |
| QR | qrcode | MIT | QR en la pantalla de proyección |
| Fuentes | @fontsource/press-start-2p, @fontsource/pixelify-sans | OFL (verificar) | Sin internet |
| Pruebas | Vitest | MIT | Mismo ecosistema que Vite |
| Calidad | ESLint + Prettier | MIT | Estilo uniforme |

Reglas de dependencias: usar las versiones estables vigentes al instalar, fijadas con `package-lock.json`. No añadir librerías de pago ni servicios en la nube. Si hace falta otra librería, debe ser de licencia libre y estar justificada.

## 4. Estructura del proyecto
```
auditas-of-court/
  package.json                 (workspaces: shared, server, client)
  shared/src/{types.ts, constants.ts, schemas.ts}
  server/src/
    index.ts                   (Express + Socket.IO)
    room/Room.ts               (estado y fases)
    game/{draw.ts, scoring.ts, coverage.ts, incidents.ts, levels.ts}
    content/loader.ts          (carga y valida JSON)
    export/{excel.ts, session.ts}
    sockets/handlers.ts
  client/src/
    main.tsx, App.tsx
    screens/                   (S01 a S12)
    components/                (Panel, Button, Chip, CoverageBar, Avatar, Npc, EvidenceCard...)
    templates/                 (ClassifyTask.tsx, RecognizeTask.tsx)
    store/, audio/, i18n/es.ts, styles/tokens.css
  content/
    departments.json, controls.json, npcs.json
    tasks/*.json
  scripts/{bots.ts, validate-content.ts, export-review.ts}
  data/sessions/
  docs/                        (los 5 documentos, mockups y licencias)
```

## 5. Modelo de datos

### 5.1 Contenido (archivos JSON, validados con zod)
```ts
type DepartmentId = 'gestion' | 'instalaciones' | 'tecnologia';
type Answer = 'conformidad' | 'no_conformidad' | 'no_aplica';
type Template = 'classify' | 'recognize' | 'matrix' | 'table_review' | 'hotspots' | 'sequence';

interface Control { id: string; title: string; department: DepartmentId; summary: string }   // id: "A.8.2"

interface Evidence {
  id: string;                    // "A82-01"
  text: string;
  answer: Answer | string;       // ver la codificación por plantilla más abajo
  options?: string[];            // recognize y matrix: ids de control
  controlId?: string;            // control de la evidencia (obligatorio si la tarea tiene varios, salvo recognize)
  rows?: { id: string; label: string }[];                 // matrix: situaciones
  table?: { columns: string[]; rows: { id: string; cells: string[] }[] };  // table_review
  spots?: { id: string; kind: SpotKind; name: string; detail: string }[];  // hotspots
  steps?: { id: string; label: string }[];                // sequence, EN EL ORDEN CORRECTO
  difficulty: 1 | 2 | 3;
  why: string;
  validated: boolean;
}

interface TaskDef {
  id: string;
  department: DepartmentId;
  controlIds: string[];
  template: Template;
  title: string;
  npcLine?: string;
  categories?: Answer[];         // solo classify
  evidences: Evidence[];         // el banco (>= 8)
  isIncident?: boolean;
}
```
El script `validate-content.ts` falla si: faltan campos, hay ids duplicados, una tarea tiene menos de 8 evidencias, falta algún nivel de dificultad, o una respuesta no pertenece a las opciones.

### 5.2 Estado de la sesión (en memoria)
```ts
interface Player {
  id: string; token: string; name: string; connected: boolean;
  department: DepartmentId | null;
  tasksCompleted: number;         // sin práctica ni incidentes
  level: 1 | 2 | 3;
  points: number;
  seenEvidenceIds: Set<string>;
  answers: AnswerRecord[];
  incidentsJoined: number;
}

interface AnswerRecord {
  taskId: string; controlIds: string[]; department: DepartmentId;
  level: 1 | 2 | 3; kind: 'task' | 'incident' | 'practice';
  startedAt: number; submittedAt: number; timedOut: boolean;
  items: { evidenceId: string; given: string | null; correct: boolean }[];
  pointsAwarded: number;
}

interface Session {
  id: string; state: 'LOBBY'|'TUTORIAL'|'PRACTICE'|'READY'|'PLAYING'|'PAUSED'|'ENDED';
  startedAt?: number; endsAt?: number;
  targetTotal: number; targets: Record<DepartmentId, number>;
  completed: Record<DepartmentId, number>; bonusTasks: number;
  incidents: { id: number; startsAtSec: number; deadline?: number; participants: string[]; success?: boolean }[];
  players: Map<string, Player>;
}
```

### 5.3 Instancia de tarea entregada al cliente
Contiene las evidencias sorteadas con `id`, `text` y (en `recognize`) `options`. **No** contiene `answer` ni `why`. El servidor guarda la instancia y su hora de inicio para calificar.

## 6. Protocolo de tiempo real (Socket.IO)

Todos los mensajes se validan con zod en el servidor.

| Evento | Dirección | Datos | Descripción |
|---|---|---|---|
| `player:join` | C → S | `{ name }` | Entra; responde `player:welcome { token, playerId }` |
| `player:rejoin` | C → S | `{ token }` | Reconexión; devuelve el estado completo |
| `state:update` | S → C | estado público | Fase, reloj, cobertura, jugadores y su departamento |
| `facilitator:auth` | C → S | `{ pin }` | Autentica al facilitador |
| `facilitator:action` | C → S | `{ action: 'tutorial'\|'start'\|'pause'\|'resume'\|'end' }` | Cambia la fase |
| `practice:request` / `practice:submit` | C ↔ S | igual que tarea | Práctica sin puntos |
| `dept:enter` | C → S | `{ department }` | Cambia de departamento |
| `tasks:list` | S → C | tarjetas de control y veces hechas | Lista del departamento |
| `task:request` | C → S | `{ taskId }` | Pide una tarea; responde `task:instance` |
| `task:submit` | C → S | `{ instanceId, answers: { evidenceId, given }[] }` | Envío único |
| `task:result` | S → C | resultado con respuestas, motivos y puntos | Tras calificar |
| `coverage:update` | S → C | `{ byDept, total }` | Al completarse una tarea |
| `incident:start` / `incident:progress` / `incident:end` | S → C | cuenta atrás y avance | Eventos cooperativos |
| `game:end` | S → C | informe | Podio y reconocimientos |

Rutas HTTP:
- `GET /api/export?scope=all|podium` (requiere PIN): descarga el Excel.
- `GET /api/health`: estado del servidor.

## 7. Lógica del servidor

### 7.1 Niveles
```
nivel = tasksCompleted <= 3 ? 1 : tasksCompleted <= 7 ? 2 : 3     // tasksCompleted cuenta antes de la tarea actual
parámetros = { 1: { n: 3, tiempoSeg: 54 }, 2: { n: 4, tiempoSeg: 60 }, 3: { n: 5, tiempoSeg: 60 } }
```

### 7.2 Sorteo de evidencias
Filtrar por `difficulty <= nivel`, priorizar el nivel actual, excluir `seenEvidenceIds`, mezclar y tomar `n`. Si el banco se agota, reutilizar sin repetir dentro de la misma tarea. Evitar que todas tengan la misma respuesta.

### 7.3 Calificación y puntos
- Validar que la instancia exista, pertenezca al jugador y no se haya enviado antes.
- Fuera de tiempo (con 2 s de tolerancia de red): las no respondidas cuentan como incorrectas.
- `p = correctas / total`.
- `bono = 1 + 0.5 × tr / tL`, con `tr = max(0, tL − tiempoUsado)`. Si `tiempoUsado / n < 0.8 s`, `tr = 0`.
- `puntos = round(100 × nivel × p × bono)`. Práctica: 0.
- Cada tarea (no práctica) incrementa `completed[department]` y `tasksCompleted`; las de incidente no.

### 7.4 Cobertura
```
cobertura = min(1, (Σ min(completed[d], targets[d]) + bonusTasks) / targetTotal)
targetTotal = jugadoresConectadosAlIniciar × 10
targets = { tecnologia: round(0.40 T), gestion: round(0.35 T), instalaciones: T − las otras dos }
bonusTasks (por incidente exitoso) = round(0.03 × T)
```
Si `cobertura >= 1`, la partida pasa a `ENDED` (auditoría completa).

### 7.5 Incidentes
Cada `incidents.everySec` (180 s por defecto) del reloj, mientras dure la partida: `incident:start` con ventana de 90 s. Se genera una instancia de incidente (tarea con `isIncident`, 3 evidencias de A.5.26, 45 s). Se resuelve cuando 3 jugadores distintos la completan dentro de la ventana. Éxito: `bonusTasks += round(0.03 × T)` y +150 puntos a quienes participaron. Fracaso: sin penalización.

### 7.6 Reconocimientos y medalla
Se calculan al terminar según `02_GAME_DESIGN.md`, secciones 8.3 y 8.4.

## 8. Exportación a Excel

Archivo `auditas-YYYYMMDD-HHmm.xlsx`, generado con `exceljs`. Botones del facilitador: "Descargar todos los resultados" (`scope=all`) y "Descargar solo el podio" (`scope=podium`, solo los 3 mejores en `Ranking` y `Detalle`).

| Hoja | Columnas |
|---|---|
| `Resumen` | Fecha, estado de la auditoría (completa o parcial), medalla, precisión del equipo, cobertura total y por departamento, jugadores al inicio, jugadores al final, desconexiones, incidentes (resultado) |
| `Ranking` | Puesto, nombre, puntos, precisión, tareas hechas, tiempo medio por tarea, tareas por departamento, reconocimientos |
| `Detalle` | Nombre, hora, departamento, control, plantilla, nivel, tipo (tarea o incidente), evidencia, respuesta dada, respuesta correcta, acierto, tiempo, puntos |
| `Controles` | Control, departamento, intentos, aciertos, porcentaje de acierto (ordenado de menor a mayor) |

Además se guarda el respaldo `data/sessions/<id>.json` con el estado completo para poder reexportar.

## 9. Seguridad
- **Respuestas en servidor:** `answer` y `why` solo salen en `task:result`, nunca antes.
- **Facilitador:** acceso con PIN (`FACILITATOR_PIN`; si no se define, se genera uno al azar y se imprime en consola). Las acciones del facilitador se rechazan sin autenticación.
- **Validación de entradas:** todo mensaje se valida con zod; nombres limitados a 40 caracteres y tratados como texto (React ya escapa el HTML).
- **Instancias de un solo uso:** una instancia no puede enviarse dos veces ni por otro jugador.
- **Límite de ritmo:** máximo 10 mensajes por segundo por conexión.
- **Datos personales:** los nombres reales solo se guardan en los archivos locales de `data/sessions/`. No hay servicios externos. Indicar al facilitador cómo borrarlos (`npm run clean:sessions`).
- **Sin secretos en el cliente** y sin llamadas a internet.

## 10. Rendimiento y compatibilidad
- Mensajes pequeños (menos de 5 KB). El reloj se difunde a 1 Hz; la cobertura, al instante.
- Uso de CPU y memoria despreciable para 25 clientes.
- Navegadores: Chrome, Edge y Firefox (últimas 2 versiones) en escritorio. Ventana de 1600 px de ancho o más.
- Sistema del servidor: Windows 10 u 11. El código no debe depender de rutas de un solo sistema (usar `path`).

## 11. Despliegue local en Windows
```powershell
winget install OpenJS.NodeJS.LTS
npm install
npm run validate:content
npm run build
npm start
```
- `npm start` sirve cliente y API en `http://<IP-del-portátil>:3000`. La IP se ve con `ipconfig` (dirección IPv4).
- Permitir el puerto en el firewall (PowerShell como administrador, red privada):
```powershell
New-NetFirewallRule -DisplayName "Auditas of Court" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```
- La pantalla de proyección (`/proyeccion`) muestra un QR con la URL de jugador.
- Variables de entorno: `PORT` (3000), `FACILITATOR_PIN`, `MAX_PLAYERS` (30).
- Riesgo de red: algunas redes wifi aíslan a los dispositivos entre sí. Probar con varios equipos antes de la sesión. Alternativas gratuitas si falla: un hotspot del propio portátil, o un túnel gratuito de tipo Cloudflare Tunnel.

## 12. Extensibilidad
Una plantilla nueva se añade creando un componente en `client/src/templates/`, registrándolo en el mapa `templates`, sus campos en `shared/src/schemas.ts` y cómo se compara su respuesta en `server/src/game/answers.ts`. Para varias salas, instanciar varias `Room` indexadas por `roomId`.

### 12.1 Plantillas de la fase 2: codificación de la respuesta
Todo viaja como texto (`given` hasta 200 caracteres). Los ids de fila, paso y objeto son cortos y no llevan `: ; , >`.

| Plantilla | Formato de `answer` / `given` | Comparación (`normalizeAnswer`) |
|---|---|---|
| classify / recognize | categoría o id de control | igualdad |
| matrix | `fila:control;fila:control` | pares ordenados por fila |
| table_review, hotspots | ids marcados separados por coma (vacío = ninguno) | conjunto ordenado, sin repetidos |
| sequence | ids de los pasos separados por `>` | orden exacto |

- **Sin filtraciones:** `presentEvidence` arma lo que ve el jugador; nunca incluye `answer`, `why` ni `validated`. En `sequence` los pasos se mezclan al abrir la tarea (y se guarda el orden mezclado para la reconexión).
- **Resultado legible:** `describeAnswer` genera el texto de «Tu respuesta» y «Correcta» (`givenLabel`/`answerLabel`) para la pantalla de resultado y la hoja `Detalle` del Excel.
- **Validación del contenido** (`validate:content`): cada plantilla exige sus campos y rechaza los de otra; en `matrix` todas las filas deben asignarse a una opción válida; en `table_review` y `hotspots` debe haber al menos un elemento con problema y al menos uno correcto, y las celdas deben coincidir con las columnas; en `sequence` `answer` debe ser el orden de `steps`.
