# 05. DEVELOPMENT_GUIDELINES: Guía de desarrollo

Plazo total: **2 días**. El objetivo es una versión jugable y robusta, no completa. Se desarrolla con Claude Code desde Antigravity, sin repositorio de GitHub (carpeta local con respaldos).

## 1. Reglas de trabajo para el agente
1. Leer primero los documentos 01 a 04. Si algo se contradice, mandan 02 (reglas) y 04 (técnica).
2. Hacer primero lo marcado **P0**; no empezar **P1** hasta que P0 esté probado.
3. Todo texto visible en español, desde `client/src/i18n/es.ts`. Nombres de código en inglés.
4. El servidor es la autoridad: el cliente nunca calcula puntos ni conoce respuestas.
5. Solo dependencias de licencia libre ya listadas; consultar antes de añadir otras.
6. No inventar contenido de ISO: usar `content/` tal como lo entregue el usuario; los borradores llevan `validated: false`.
7. Mantener el juego funcionando sin internet (fuentes y assets en local).
8. Tras cada etapa: compilar, ejecutar pruebas y dejar el proyecto arrancable con `npm start`.
9. Mantener `GAME_NAME` en `shared/src/constants.ts` y usarlo en todas las pantallas (los mockups muestran "Operación 27001", que debe sustituirse).
10. Hacer copias de la carpeta al terminar cada etapa (no hay Git); si se desea, `git init` local es opcional.

## 2. Etapas y prioridades

### Día 1: núcleo jugable
| Etapa | Tareas | Prioridad | Criterio de salida |
|---|---|---|---|
| E1 Base | Workspaces, TypeScript, Vite, Express + Socket.IO, tokens CSS, fuentes locales, escenario escalado 1280 × 720 | P0 | `npm start` sirve una pantalla con el estilo |
| E2 Contenido | Esquemas zod, carga de JSON, `validate:content`, contenido de ejemplo (2 tareas) | P0 | El script valida y falla con errores claros |
| E3 Sala y fases | `Room`, estados, `player:join`/`rejoin`, panel del facilitador con PIN, lobby | P0 | Varios navegadores entran y el facilitador cambia de fase |
| E4 Minijuego `classify` | Sorteo, niveles, calificación, puntos, pantalla S07 y S08, tutorial y práctica | P0 | Un jugador completa tareas de punta a punta |
| E5 Mapa y cobertura | S05, S06, barras, cobertura, fin de partida por tiempo o 100 % | P0 | La cobertura sube para todos en tiempo real |

### Día 2: completar y endurecer
| Etapa | Tareas | Prioridad | Criterio de salida |
|---|---|---|---|
| E6 Resultados | Podio S10, reconocimientos, medalla, exportación Excel (todos / podio) | P0 | El Excel abre con las 4 hojas correctas |
| E7 Incidentes | Dos eventos, banner S09, bono y puntos | P0 | Se activan a los 6:00 y 13:00 |
| E8 Contenido real | Cargar los 13 controles MVP con bancos de ≥ 8 evidencias | P0 | `validate:content` sin errores |
| E9 Robustez | Reconexión, pausa, límite de ritmo, respaldo JSON, bots de carga | P0 | Prueba de 25 clientes superada |
| E10 Pulido | Sonidos y silencio, proyección S12 + QR, plantilla `recognize`, animaciones | P1 | Todo funciona con y sin sonido |
| E11 Ampliación | Resto de controles (27), otras plantillas | P2 | Solo si sobra tiempo |

Si el tiempo se agota, el orden de recorte es: E11, E10 (excepto sonido de silencio), `recognize`. **Nunca recortar E6 ni E9.**

## 3. Convenciones de código
- TypeScript estricto (`strict: true`), sin `any` salvo justificación.
- Tipos y esquemas compartidos en `shared/`; cliente y servidor los importan.
- Archivos pequeños, una responsabilidad. Funciones de lógica del juego **puras** (reciben datos, devuelven resultados) para probarlas fácil.
- Nombres: `camelCase` variables y funciones, `PascalCase` componentes y tipos, `UPPER_SNAKE_CASE` constantes, archivos de componentes en `PascalCase.tsx`.
- Constantes de reglas en `shared/src/constants.ts` (tiempos, puntos, umbrales), nunca números mágicos repartidos.
- Comentarios breves en español cuando la razón no sea evidente.
- ESLint y Prettier al guardar y en `npm run lint`.

Constantes mínimas:
```ts
export const GAME_NAME = 'Auditas of Court';
export const MATCH_SECONDS = 20 * 60;
export const MAX_PLAYERS = 30;
export const TASKS_PER_PLAYER_TARGET = 10;
export const LEVELS = { 1: { n: 3, seconds: 54 }, 2: { n: 4, seconds: 60 }, 3: { n: 5, seconds: 60 } };
export const INCIDENT_STARTS_SEC = [360, 780];
export const INCIDENT_WINDOW_SEC = 90;
export const INCIDENT_PLAYERS_NEEDED = 3;
export const INCIDENT_POINTS = 150;
export const INCIDENT_BONUS_RATIO = 0.03;
export const MIN_SEC_PER_EVIDENCE = 0.8;
```

## 4. Pruebas

### 4.1 Unitarias (Vitest, lógica pura del servidor)
| Módulo | Casos |
|---|---|
| `levels` | Límites de nivel (3, 4, 7, 8 tareas) |
| `draw` | Sin repetir por jugador, nivel correcto, sin respuestas iguales, banco agotado |
| `scoring` | Fórmula, bono de tiempo, sin bono bajo 0,8 s por evidencia, práctica = 0, fuera de tiempo |
| `coverage` | Tope por departamento, bono de incidentes, 100 % = fin |
| `incidents` | 3 jugadores distintos, ventana vencida, sin duplicar participantes |
| `awards` | Desempates por precisión y tiempo, premios sin ganador |
| `loader` | Falla con ids repetidos, banco corto o respuesta fuera de opciones |

### 4.2 Integración
- Ciclo completo con 2 clientes simulados: unirse, jugar, terminar y exportar.
- Reconexión con el mismo token restaura estado y puntos.
- Un envío doble de la misma instancia se rechaza.
- Un cliente sin PIN no puede ejecutar acciones del facilitador.

### 4.3 Carga
`scripts/bots.ts` crea 25 clientes Socket.IO que entran, juegan con respuestas aleatorias y terminan una partida de 20 minutos (con opción acelerada). Medir: ninguna desconexión, actualización de cobertura menor a 1 s, Excel correcto.

### 4.4 Manual (lista previa a la sesión)
1. Probar en el portátil real con 3 o más equipos distintos en la red del campus.
2. Verificar firewall y wifi (sin aislamiento de clientes).
3. Jugar una partida corta completa y descargar los dos tipos de Excel.
4. Probar a 1600 × 900 y a 1920 × 1080.
5. Apagar y volver a conectar un cliente en plena partida.
6. Comprobar que el portátil no se suspende (plan de energía en "Nunca" y enchufado).

## 5. Criterios de aceptación

| Id | Criterio | Cómo se comprueba |
|---|---|---|
| CA-01 | 25 clientes simultáneos durante 20 minutos sin caídas | Bots + prueba manual |
| CA-02 | Al menos el 90 % de los jugadores completa la partida | Hoja `Resumen` |
| CA-03 | Cada jugador realiza al menos 8 tareas en promedio | Hoja `Ranking` |
| CA-04 | La cobertura se actualiza en menos de 1 s | Bots (medición) |
| CA-05 | El cliente nunca recibe respuestas antes de enviar | Revisión de mensajes en pruebas |
| CA-06 | El Excel tiene 4 hojas y ambas modalidades (todos / podio) | Descarga manual |
| CA-07 | `validate:content` sin errores y bancos con ≥ 8 evidencias | Script |
| CA-08 | Reconexión en menos de 10 s sin perder puntos | Prueba manual |
| CA-09 | Todo el texto visible está en español y sin dependencias de internet | Revisión con red desconectada |
| CA-10 | El juego respeta la guía visual (paleta, fuentes, estados con icono + texto) | Comparar con mockups |
| CA-11 | Sonido con botón de silencio funcional | Prueba manual |
| CA-12 | Las 13 áreas de control del MVP están cubiertas en las tres secciones | Revisión de contenido |

## 6. Contenido: flujo de trabajo
1. El agente genera borradores de bancos de evidencias en `content/tasks/*.json` con `validated: false`.
2. Se ejecuta `npm run content:export-review`, que genera un Excel o markdown legible para que el ingeniero revise controles, evidencias, respuestas y motivos.
3. El ingeniero corrige; el usuario actualiza los JSON y marca `validated: true`.
4. Antes de la sesión: `npm run validate:content -- --strict` falla si queda alguna evidencia sin validar.
5. El usuario puede añadir tareas más adelante editando solo los JSON (no hace falta tocar el código).

## 7. Scripts de npm
| Script | Función |
|---|---|
| `npm run dev` | Servidor y cliente en modo desarrollo |
| `npm run build` | Compila cliente y servidor |
| `npm start` | Arranca el servidor de producción en el puerto 3000 |
| `npm test` | Pruebas unitarias e integración |
| `npm run lint` | Revisión de estilo |
| `npm run validate:content` | Valida los JSON de contenido (`-- --strict` exige `validated: true`) |
| `npm run content:export-review` | Exporta el contenido para revisión del ingeniero |
| `npm run bots -- --n 25 --fast` | Prueba de carga con bots |
| `npm run clean:sessions` | Borra los datos de sesiones anteriores |

## 8. Despliegue y operación el día de la sesión
1. Conectar el portátil a la corriente; desactivar suspensión; cerrar programas innecesarios.
2. Conectarlo a la red del campus y anotar la IP (`ipconfig`).
3. Definir el PIN: `$env:FACILITATOR_PIN="xxxx"` y ejecutar `npm start`.
4. Abrir `/proyeccion` en el proyector (muestra el QR y la URL de jugador) y `/facilitador` en otra ventana.
5. Los estudiantes entran con su nombre oficial; el facilitador revisa conectados, lanza el tutorial y luego inicia.
6. Al terminar, descargar el Excel ("todos" o "solo podio") y guardar el respaldo de `data/sessions/`.
7. Plan B si la red falla: hotspot del portátil o un túnel gratuito; si cae el servidor, reiniciarlo y los jugadores se reconectan con su token (el estado se restaura desde el respaldo JSON).

## 9. Mantenimiento y evolución
- **Contenido:** editar JSON, ejecutar `validate:content` y reiniciar el servidor.
- **Nuevas plantillas:** componente en `client/src/templates/`, esquema en `shared`, calificador en `server/game`; documentar en `02_GAME_DESIGN.md`.
- **Nuevos controles:** agregar a `controls.json`, crear el banco (≥ 8 evidencias) y ajustar `targets` si cambia el reparto.
- **Varias salas:** instanciar más `Room` por `roomId` y agregar una pantalla de selección (fuera del MVP).
- **Respaldo:** copiar la carpeta del proyecto tras cada cambio importante.
- **Licencias:** registrar todo recurso nuevo en `docs/ASSETS_LICENSES.md`.
- **Datos:** los Excel y JSON contienen nombres reales; guardarlos con cuidado y borrarlos cuando ya no se necesiten (`clean:sessions`).

## 10. Riesgos y mitigaciones
| Riesgo | Mitigación |
|---|---|
| Wifi del campus aísla a los clientes | Prueba previa; hotspot o túnel gratuito |
| Firewall de Windows bloquea el puerto | Regla de entrada para el puerto 3000 |
| Portátil se suspende o se desconecta | Plan de energía en "Nunca" y cargador |
| Poco contenido validado a tiempo | Priorizar los 13 controles MVP (ya están los 27 en borrador); los borradores se usan con aviso |
| Retraso por el plazo de 2 días | Seguir el orden de recorte de la sección 2 |
| Nombre del juego sin confirmar | Usar la constante `GAME_NAME` |
