# 06. IMPLEMENTATION_NOTES: Estado de la implementación y decisiones

Complementa a los documentos 01 a 05. Si algo contradice a esos documentos, este archivo describe lo que **realmente** hace el código.

## 1. Estado por etapa (05_DEVELOPMENT_GUIDELINES.md §2)

| Etapa | Estado | Comprobación |
|---|---|---|
| E1 Base | Hecha | `npm run build` y `npm start` sirven el cliente con el estilo y el escenario escalado de 1280 × 720 |
| E2 Contenido | Hecha | `npm run validate:content` (esquemas zod + reglas de coherencia); 50 pruebas, 7 de ellas del cargador |
| E3 Sala y fases | Hecha | `Room`, `player:join`/`rejoin`, panel del facilitador con PIN, sala de espera |
| E4 Minijuego `classify` | Hecha | Sorteo, niveles, calificación, puntos, S07/S08, tutorial y práctica |
| E5 Mapa y cobertura | Hecha | S05/S06, barras en tiempo real, fin por tiempo o por 100 % |
| E6 Resultados | Hecha | S10, 5 reconocimientos, medalla, Excel de 4 hojas (todos / podio) |
| E7 Incidentes | Hecha | Banner S09; se activan a los 6:00 y 13:00; bono de 3 % y +150 puntos |
| E8 Contenido real | Hecha | Los 13 controles MVP + A.5.26 con banco de ≥ 8 evidencias, validados (ver `docs/VALIDACION_CONTENIDO.md`) |
| E9 Robustez | Hecha | Reconexión por token, pausa, límite de 10 msg/s, respaldo JSON, bots de carga |
| E10 Pulido | Hecha | Sonido con botón de silencio, proyección con QR, plantilla `recognize`, animaciones |
| E11 Ampliación | Hecha | Los 27 controles del alcance completo y las 4 plantillas (`matrix`, `table_review`, `hotspots`, `sequence`): 34 tareas jugables, 288 evidencias validadas |

## 2. Verificación realizada

- `npm test`: 109 pruebas pasan (la configuración del facilitador incluida: validación, bloqueo tras iniciar, efecto en niveles e incidentes y respaldo; nivel, sorteo, puntos, cobertura, incidentes, reconocimientos, cargador, sala completa con reloj simulado, pausa, respaldo y restauración, cobertura de los 27 controles, las 4 plantillas nuevas, selección de la IP de la red local y ciclo completo por sockets con exportación a Excel).
- `npm run bots -- --n 25 --fast`: 25 de 25 bots llegan al informe, 0 desconexiones, apertura de tarea p95 = 7 ms, difusión de cobertura p95 = 3 ms, Excel válido con 25 jugadores.
- `npm run bots -- --n 25` (partida de 1200 s, bots rápidos): la cobertura llega al 100 % a los ~4 min; 25 de 25, 309 tareas, 0 desconexiones, apertura de tarea p95 = 12 ms, difusión de cobertura p95 = 5 ms.
- `npm run bots -- --n 25 --seconds 360 --think 3000-6000 --rest 15000-30000` (partida de 6 min con incidentes y fin por tiempo): 25 de 25, 230 tareas, 0 desconexiones, la sala termina a los 361 s, difusión de cobertura p95 = 10 ms, Excel válido.
- **Partida de 20 minutos con ritmo de personas** (`--think 7000-15000 --rest 60000-90000`): los dos primeros intentos se interrumpieron porque Windows suspendió el equipo (el proceso quedó congelado ~38 s en uno y 494 s + 400 s en el otro; en el segundo los 25 jugadores se recuperaron con su token). **El 25 de noviembre, con el equipo despierto, pasó limpia:** 1200 s completos, 25 de 25 con informe, 0 desconexiones, ningún bloqueo del proceso, 268 tareas (10,7 por bot), apertura de tarea p95 = 29 ms, difusión de cobertura p95 = 15 ms, cobertura final 98 % y Excel válido.
- Recuperación de red en el navegador: con la red cortada en pleno envío de una tarea, al volver la conexión el resultado aparece en ~1 s con los puntos correctos.
- Recorrido en Chrome a 1920 × 1080 y 1600 × 900 con jugadores en contextos separados: entrada, sala, tutorial, práctica, mapa, lista de tareas, tarea `classify` y `recognize`, resultado, incidente resuelto, informe, facilitador y proyección. Arrastrar y soltar con ratón comprobado bajo el escalado. Sin errores de consola.
- `npm run lint` y `npx tsc` sin errores.

- **Sin internet (CA-09):** recorrido completo en Chrome 158 y Edge 158 bloqueando toda petición que no fuera al servidor local: ninguna petición externa, fuentes cargadas en local, sin errores. Las URL que aparecen en el bundle son identificadores (espacio de nombres SVG, enlaces de errores de React, `$schema` de zod), no descargas.
- **Navegadores:** Chrome 158 y Edge 158 comprobados. Firefox no está instalado en el equipo de desarrollo y no se probó.
- **Accesibilidad:** auditoría automática con axe-core (WCAG 2.1 A y AA) en 11 pantallas (PIN, entrada, sala, facilitador, tutorial, práctica, mapa, lista de tareas, tarea de tabla, resultado e informe): sin infracciones tras corregir un `aria-label` de la tarjeta de evidencia. No sustituye una prueba con lector de pantalla.
- **Respaldo:** copia del proyecto sin dependencias en `VideoJuego ISO - respaldo 2026-11-25.zip` (Escritorio).

**No se pudo comprobar aquí** (lista previa a la sesión, 05 §4.4): prueba en el portátil real con 3 o más equipos en la red del campus, firewall, aislamiento de clientes del wifi, partida con personas y Firefox.

## 3. Criterios de aceptación

| Id | Estado | Nota |
|---|---|---|
| CA-01 | Cumple con bots | Partida completa de 20 min con 25 clientes a ritmo de personas: 0 desconexiones y 25 de 25 con informe. Falta confirmarlo con personas y en la red del campus |
| CA-02 | Cumple con bots | 100 % de los bots recibe el informe |
| CA-03 | Por confirmar | Depende de las personas; con ritmo realista de bots salen ~4 tareas por minuto de partida acortada |
| CA-04 | Cumple | La cobertura se difunde al instante (p95 = 3 ms en localhost) |
| CA-05 | Cumple | Prueba de integración: la instancia y el catálogo no contienen `answer` ni `why` |
| CA-06 | Cumple | Excel con `Resumen`, `Ranking`, `Detalle` y `Controles`, en modo todos y podio |
| CA-07 | Cumple | `validate:content -- --strict` sin errores. La validación la hizo el asistente de IA contra ISO/IEC 27002:2022, no un ingeniero (ver `docs/VALIDACION_CONTENIDO.md`) |
| CA-08 | Cumple | Prueba de integración y en el navegador: el mismo token restaura puntos y la tarea abierta (en menos de 1 s al volver la red; 25 jugadores recuperados tras una suspensión de ~8 min) |
| CA-09 | Cumple | Recorrido completo en Chrome y Edge bloqueando todo acceso externo: ninguna petición a internet y fuentes en local |
| CA-10 | Cumple | Paleta, fuentes, bordes y sombras duras, iconos con texto y color |
| CA-11 | Cumple | Botón de silencio en todas las pantallas, estado en `localStorage` (`auditas.muted`) |
| CA-12 | Cumple | Los 13 controles del MVP tienen banco en las tres secciones, y además los 27 del alcance completo (hay una prueba que lo comprueba) |

## 4. Decisiones que se apartan del diseño original (a revisar)

1. **Audio sin `howler` ni archivos.** Los 10 sonidos se sintetizan con Web Audio (osciladores de onda cuadrada y triangular). Evita licencias, descargas y dependencias; el volumen es bajo y se silencia con un botón. Si se prefieren archivos CC0, basta con reemplazar `client/src/audio/sfx.ts` manteniendo `sfx(nombre)`.
2. **Protocolo.** `dept:enter` devuelve las tarjetas por acuse (no hay evento `tasks:list`). Se añadieron `viewer:join` (proyección), `facilitator:state` (tabla de jugadores), `task:closed` y la acción `reset` ("Nueva sesión"). Rutas HTTP extra: `/api/info` y `/api/qr.svg` (para el QR de la proyección).
3. **Etapas por jugador.** `PRACTICE` y `READY` no son estados de la sesión: la sesión se queda en `TUTORIAL` y cada jugador avanza por `tutorial → practice → ready`. El facilitador puede iniciar aunque alguien no haya terminado la práctica.
4. **Tareas con tiempo.** Se aceptan respuestas hasta 2 s después del límite; si llegan más tarde se anulan. Una tarea abandonada (cliente caído) se cierra sola 15 s después de su límite y cuenta como tarea fallida. La pausa congela el reloj general, los de las tareas abiertas y el del incidente, tanto en el servidor como en la cuenta atrás que ve el jugador (hay pruebas para ello).
5. **Tareas abiertas al terminar.** Si la auditoría termina (por tiempo o 100 %) mientras alguien responde, esa tarea no se califica.
6. **Incidentes.** Los puntos normales de la tarea de incidente se suman además de los +150. Participar es completar la tarea dentro de la ventana, acierte o no; cada jugador puede aportar una vez por evento y la tarea solo aparece en Tecnología mientras el incidente está activo. Con `MATCH_SECONDS` menor a 1200 los incidentes se reparten en proporción (solo para pruebas).
7. **Tarjetas de tarea.** "Veces hecha" es el total del equipo. Una tarjeta por control, ordenadas por número de control, y al final las de «¿Qué control es?» (34 tareas jugables: Gestión 13, Seguridad Física 7, Tecnología 14). La lista se desplaza cuando no cabe.
8. **Formato de contenido.** Se añadieron campos: `method` y `summary` en `controls.json` (ayuda de la pantalla de tarea), `welcome` y `palette` en `npcs.json`, `controlId` por evidencia (obligatorio si una tarea `classify` cubre varios controles, para las estadísticas por control) y `isPractice` en la tarea de práctica.
9. **Excel del jugador.** El botón "Descargar Excel" del mockup solo está en el panel del facilitador (la descarga exige PIN). El informe del jugador no lo muestra.
10. **Restauración tras una caída.** Se guarda `data/sessions/<id>.json` cada 10 s durante una sesión en curso. Al arrancar se restaura la última sesión sin terminar de las últimas 2 horas, **en pausa**, y los jugadores vuelven con su token. `RESTORE_SESSION=0` lo desactiva.
11. **Dirección del QR.** La consola lista todas las direcciones con la IP de la red local real primero (el QR de la proyección usa esa primera), deja al final los adaptadores virtuales (VirtualBox, VMware, Hyper-V, Docker, WSL) y descarta las direcciones de enlace local; así el QR no apunta a una red que los estudiantes no ven. Si la máquina tiene varias redes reales, hay que comprobar cuál es la del campus.
12. **Carpeta `docs/` y `documentation/`.** Los documentos de diseño siguen en `documentation/`; `docs/` guarda las guías de despliegue y validación y las licencias; los mockups están en `assets/Images/`.
13. **Reconexión.** Socket.IO envía lo que quedó en cola al reconectar *antes* de que el cliente vuelva a entrar con su token, y el servidor respondería `NOT_JOINED`. El cliente ahora mantiene una compuerta: tras una caída, las peticiones normales esperan a que `player:rejoin` termine (las de identidad pasan siempre). Si un envío de tarea falla por la red se reintenta cada 1,5 s mientras la tarea siga abierta, y un fallo ya no deja la pantalla bloqueada. El servidor usa `pingInterval` de 10 s y `pingTimeout` de 20 s (antes 5 s y 8 s) para tolerar cortes breves del wifi del campus.
14. **Plantillas de la fase 2.** Los documentos solo nombraban `matrix`, `table_review`, `hotspots` y `sequence`; sus reglas son una propuesta de desarrollo (ver `02_GAME_DESIGN.md` §4.5 y `04_TECHNICAL_GUIDELINES.md` §12.1). Para no cambiar la dificultad del juego, las tareas con evidencias pesadas muestran menos evidencias y dan más tiempo en total. La escena de `hotspots` se dibuja con 10 iconos de píxeles (`client/src/components/SpotIcon.tsx`) y el estado de cada objeto lo cuenta su texto, no el dibujo. Para cambiar cualquiera de estas decisiones basta con editar `TEMPLATE_PROFILES` o el componente de la plantilla.
15. **Dependencias.** `exceljs` arrastraba un `uuid` con una vulnerabilidad moderada; `package.json` fuerza `uuid ^11.1.1` con `overrides` y `npm audit` queda en 0. `npm ls uuid` lo marca como "invalid" (exceljs pide la v8) pero la exportación a Excel está probada (pruebas y bots). Versiones fijadas con `package-lock.json`.
16. **Configuración de la partida por el facilitador.** Pestaña «Configuración» del panel: duración, máximo de jugadores, meta de tareas por jugador, evidencias y tiempo de los 3 niveles, umbrales de nivel y los incidentes (minutos de inicio, ventana, jugadores necesarios, puntos). Los valores por defecto siguen siendo las constantes de `shared/src/constants.ts` (`defaultGameSettings()`); los límites y la validación están en `shared/src/settings.ts` y se aplican en cliente y servidor. Solo se edita en sala y tutorial: cambiarla con la auditoría en curso alteraría la partida de quienes ya juegan. Se conserva al pulsar «Nueva sesión» y se guarda en el respaldo, de modo que una restauración tras una caída usa las mismas reglas. Pausar, reanudar y terminar ya existían en el panel y siguen igual.
17. **Publicación en internet.** El despliegue pasa de la red local a un host web. Se añadieron `PUBLIC_URL` (el QR usa esa dirección), `TRUST_PROXY`, bloqueo de PIN por IP (5 fallos, 15 min; también en `/api/export`, que ya no acepta el PIN por la URL), PIN aleatorio de 12 caracteres en modo público, cabeceras de seguridad, `Dockerfile` y `docker-compose.yml`. Requiere un VPS o un contenedor con una sola instancia y WebSockets; el hosting compartido de Hostinger no sirve. Guía en `docs/DESPLIEGUE.md`. **No probado en un servidor remoto real**: la prueba de carga y la de latencia hay que repetirlas allí.
18. **Varias partidas seguidas.** «Nueva sesión» ya no arrastra a los jugadores desconectados (quedaban como fantasmas en la lista) y se puede usar en cualquier estado. Nuevo botón «Jugar otra vez» (acción `restart`): reinicia y arranca la auditoría al instante con los jugadores conectados, sin tutorial; sirve tras terminar una partida o para descartar la que está en curso (con confirmación y sin informe). La configuración de la partida se conserva.
19. **Versión SERRANEXO (cambio de concepto pedido por el propietario).** Se reemplaza la empresa SoftCorp (3 departamentos, 27 controles, 34 tareas) por **SERRANEXO Software S.A.S.** a partir del documento «ISO27001_AnexoA_actividades_videojuego». Decisiones del propietario: contenido reemplazado, 20 controles (5 por departamento), cadena por jugador de una sola vez y en orden, y no conformidades que solo afectan a puntos y evaluación (no bloquean).
    - **Departamentos y controles.** Tecnología y TI (A.5.3, A.8.4, A.8.25, A.8.28, A.8.29), Seguridad de la Información (A.5.2, A.5.15, A.8.16, A.6.3, A.8.34), Operaciones (A.5.37, A.8.9, A.8.15, A.8.31, A.8.32) y Gerencia General (A.5.1, A.5.4, A.5.31, A.5.36, A.5.35). Operaciones toma A.8.9 y A.8.31 (que el Excel asigna a TI) porque el propio documento las agrupa en la sala de Operaciones; en Gerencia, el Excel solo trae A.5.1, así que **se completaron A.5.4, A.5.31, A.5.35 y A.5.36** de ISO/IEC 27002:2022. El incidente (publicación sin aprobación, A.8.32) ocurre en Operaciones; la práctica usa A.5.1.
    - **Cadena y sin repetición.** Cada tarea tiene `order` (1 a 5) dentro de su departamento. El servidor rechaza pedir una tarea ya hecha (`TASK_DONE`) o una cuya anterior no está hecha (`TASK_LOCKED`); las tarjetas muestran hecha, disponible o bloqueada. Un jugador puede hacer como máximo 20 tareas; la meta de cobertura se limita a esa cantidad y se reparte **por igual** entre los 4 departamentos.
    - **No conformidades (por tarea normal; no en práctica ni incidentes).** Ninguna: todo correcto. **Mayor:** más de un tercio de evidencias erradas, no responder nada, o (solo en `classify`) dar por conforme algo que incumplía. **Menor:** cualquier otro error. Restan 25 (menor) o 60 puntos (mayor) a la tarea, sin bajar de 0. En el informe: dictamen del equipo (conforme si ≤ 5 % de tareas con mayor y ≤ 25 % con menor; no conforme si > 15 % con mayor; con observaciones en el resto) y la medalla pide además ≤ 5 % (oro) o ≤ 15 % (plata) de tareas con no conformidad mayor. Constantes en `shared/src/constants.ts` (`NC_RULES`, `MEDAL_MAX_MAJOR_SHARE`, `AUDIT_OPINION_RULES`). El Excel gana la hoja «No conformidades» y columnas de no conformidad en Resumen, Ranking y Detalle.
    - **Contenido.** 20 tareas + incidente + práctica, 189 evidencias, redactadas por cuatro agentes de IA (uno por departamento) a partir de las fichas del documento y revisadas y validadas por el asistente contra ISO/IEC 27002:2022. **Ningún humano experto ha validado este contenido**; ver `docs/VALIDACION_CONTENIDO.md`.
    - **Verificado:** 131 pruebas; 25 bots (partida rápida: 25 de 25 con informe, hoja nueva en el Excel); recorrido en navegador (mapa de 4 salas, cadena bloqueada y hecha, no conformidad en el resultado, dictamen en el informe). **Pendiente:** partida completa de 20 minutos y prueba con personas con el contenido nuevo; el servidor de Render sigue con la versión anterior hasta que se suba esta.
20. **Versión individual con casos para razonar (segundo cambio de concepto pedido por el propietario).** Decisiones del propietario: cada persona juega sola y el docente ve los resultados; preguntas abiertas con **autoevaluación guiada**; cada tarea es un **caso** (situación general, decisión y hallazgo redactado); elemento interactivo: **investigar registros** antes de decidir; departamentos y tareas de **libre elección**, cada una una sola vez.
    - **Arquitectura.** Ya no hay sala compartida, facilitador que dirija ni cooperación: un `Hub` (`server/src/room/Hub.ts`) crea una `Room` individual por persona (con su reloj, su cobertura y su incidente) y el panel del docente las lista. Se quitan la sala de espera, el tutorial grupal, el podio, los reconocimientos, el ranking y las 6 plantillas anteriores (clasificar, reconocer, emparejar, tabla, objetos y secuencia); todo es un caso. El docente solo puede **terminar todas** las auditorías en curso, **borrar resultados** y cambiar la configuración, que se aplica a las auditorías que empiecen después.
    - **El caso.** Hasta 2 registros por caso (`RECORD_QUERY_LIMIT`): el servidor entrega el contenido solo al solicitarlo, así que la respuesta y los registros no salen antes. La decisión se califica sola; el hallazgo redactado no. Al entregar la tarea se ve el hallazgo modelo y los criterios, y la persona marca los que cumplió: eso da hasta `REASONING_POINTS × nivel` puntos extra, **solo por los casos con la decisión acertada**. La autoevaluación depende de la honestidad de la persona (no hay calificación automática del texto, por decisión del propietario); las no conformidades y la medalla dependen solo de la decisión, no de la autoevaluación.
    - **Reglas.** 2 casos por tarea en los niveles 1 y 2 y 3 en el 3 (200 s, 200 s y 300 s por tarea). La no conformidad es mayor si se erra **más de la mitad** de los casos (antes, un tercio: con 2 casos un error sería siempre mayor), si no se responde nada o si se da por conforme algo que incumplía. La auditoría dura 45 min por defecto; incidentes a los 15 y 31 min, con 2 min para atenderlos, atendibles por una sola persona. La cobertura es la propia: 20 tareas, 5 por departamento.
    - **Contenido.** 20 tareas + incidente + práctica, 109 casos con 3 o 4 registros cada uno, criterios y hallazgo modelo, redactados por cuatro agentes de IA y validados por el asistente; **ningún experto humano lo ha revisado** (ver `docs/VALIDACION_CONTENIDO.md`).
    - **Verificado:** 109 pruebas; 25 bots (500 tareas, 25 de 25 con informe, Excel con 5 hojas); recorrido en navegador (tutorial, práctica, investigar con límite, decidir, redactar, resultado con modelo y criterios, autoevaluación, tarea hecha no repetible, panel del docente, informe y nueva auditoría). **Pendiente:** prueba con estudiantes reales, partida completa de 45 minutos y repetir las pruebas de carga y el ensayo de inactividad en el servidor de Render con esta versión.


## 5. Validación del contenido

- Por decisión del propietario, el ingeniero no valida el contenido. Lo validó el asistente de IA contra ISO/IEC 27000, 27001 y 27002:2022: se corrigieron 47 evidencias y 6 resúmenes que citaban un control vecino, y las 288 quedaron con `validated: true`. El detalle, los criterios y las limitaciones están en `docs/VALIDACION_CONTENIDO.md`.
- Limitación: la revisión se hizo sin el texto oficial de las normas y no equivale a la firma de un auditor certificado. Conviene que alguien con esa formación revise una muestra, sobre todo las evidencias de dificultad 3.
- Contenido nuevo o modificado: se pone `"validated": false`, se revisa (`npm run content:export-review` genera un Excel para hacerlo) y se vuelve a marcar; `npm run validate:content -- --strict` debe pasar antes de cada sesión.
- Los textos del tutorial, los nombres de las tarjetas y los diálogos de los NPC son borradores (02 §12) y están centralizados: tutorial y textos de interfaz en `client/src/i18n/es.ts`; NPC en `content/npcs.json`; frases de cada tarea en `npcLine`.

## 6. Mantenimiento rápido

- Cambiar un número de regla (tiempos, puntos, umbrales): `shared/src/constants.ts`.
- Cambiar el nombre del juego: `GAME_NAME` en el mismo archivo.
- Nueva plantilla: componente en `client/src/templates/`, registro en `templates/index.ts`, esquema en `shared/src/schemas.ts` y calificación en `server/src/game/scoring.ts` si el tipo de respuesta cambia.
- Varias salas: instanciar más `Room` por `roomId` (hoy hay una sola, creada en `server/src/index.ts`).

## 7. Antes de la sesión real

1. Plan de energía en «Nunca» (suspender y apagar pantalla), portátil enchufado y sin modo de ahorro: Windows congeló todo el servidor durante las pruebas de 20 minutos cuando el equipo estuvo inactivo (ver §2).
2. (Hecho en el equipo de desarrollo el 25 de noviembre.) Repetirla en el portátil de la sesión: `npm run bots -- --n 25 --think 7000-15000 --rest 60000-90000` (≈ 20 min). Debe terminar con 25 de 25 y 0 desconexiones.
3. `npm run validate:content -- --strict` sin errores (hoy pasa: ver `docs/VALIDACION_CONTENIDO.md`).
4. Probar con 3 o más equipos reales en la red del campus (firewall y aislamiento de clientes del wifi) y comprobar que la dirección del QR de `/proyeccion` es la de esa red.
5. Tras la sesión: descargar el Excel y ejecutar `npm run clean:sessions` (los archivos contienen nombres reales).
