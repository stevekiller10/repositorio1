# 01. PROJECT_OVERVIEW: Visión y contexto del proyecto

> **Actualización (versión SERRANEXO):** la empresa ficticia es ahora SERRANEXO Software S.A.S., con 4 departamentos, 20 controles, tareas en cadena y no conformidades. Donde este documento dice SoftCorp o 3 departamentos, vale lo nuevo. Detalle en `06_IMPLEMENTATION_NOTES.md`, decisión 19.


> **Actualización (versión individual):** el juego es individual: cada persona audita sola a SERRANEXO y el docente ve los resultados. Donde este documento habla de equipo, facilitador, sala o cooperación, vale lo nuevo. Detalle en `06_IMPLEMENTATION_NOTES.md`, decisión 20.

> **Nombre de trabajo:** Auditas of Court. El nombre vive en un solo lugar del código (`GAME_NAME` en `shared/src/constants.ts`) y se puede cambiar sin tocar nada más. Los mockups muestran el nombre anterior "Operación 27001": hay que reemplazarlo por `GAME_NAME`.
>
> **Idioma:** todo el texto visible del juego y de estos documentos está en español. Solo los nombres técnicos del código (variables, tipos, archivos, eventos) van en inglés.

## 1. Concepto y propósito

Auditas of Court es un videojuego web, cooperativo y multijugador, que gamifica el trabajo de un auditor de TI frente a las normas ISO/IEC 27000, 27001 y 27002 (edición 2022).

Los jugadores recorren los departamentos de una empresa de software ficticia, SoftCorp. En cada departamento revisan evidencias (situaciones breves de la vida real) y deciden si cumplen o no con un control del Anexo A de ISO/IEC 27001:2022. En 20 minutos el equipo debe auditar la empresa completa.

**Propósito educativo:** que el estudiante practique, de forma rápida y bajo presión, lo que hace un auditor: reconocer controles, y distinguir una conformidad de una no conformidad. El juego no sustituye la charla previa; la refuerza.

## 2. Público objetivo

- Estudiantes de último semestre de Ingeniería en Tecnologías de la Información (supuesto a confirmar).
- Entre 20 y 25 jugadores por sesión (el sistema se diseña para 25 y admite un máximo de 30).
- Juegan presencialmente en el campus, cada uno en su computador, con buena capacidad de equipo (pantallas de 1600 px de ancho o más).
- Antes de jugar reciben una charla breve sobre ISO 27000, 27001 y 27002, dada por estudiantes del equipo, que además explican cómo se juega.
- Un ingeniero valida el contenido ISO.
- Roles: **jugador** (estudiante auditor) y **facilitador** (estudiante del equipo que dirige la sesión).

## 3. Experiencia que se desea ofrecer

- **Rápida y exigente:** 20 minutos de auditoría con presión de tiempo y dificultad que sube con cada tarea, para generar criticidad.
- **Cooperativa:** todos comparten barras de cobertura por departamento y el equipo gana junto; la competencia es solo un ranking lúdico.
- **Clara:** cada tarea se entiende en menos de 10 segundos y termina con una explicación breve del control ISO.
- **Visual:** pixel art de oficina nocturna con sonidos suaves de 8 bits (ver `03_UI_UX_AND_ASSETS.md`).
- **Sin historia:** no hay narrativa. El único contexto es: "audita SoftCorp antes de que se acabe el tiempo". Los personajes no jugables (NPC) solo dan contexto en 1 o 2 líneas.

## 4. Alcance y objetivos

### Objetivos
1. Entregar un juego web jugable por 20 a 25 estudiantes a la vez, en una sola sala, dentro de la red del campus.
2. Cubrir los controles más importantes y más aplicables a la vida real del Anexo A de ISO/IEC 27001:2022, repartidos en 3 departamentos.
3. Generar al final un podio con los 3 mejores auditores y un archivo Excel con los resultados.
4. Hacer que agregar contenido nuevo sea tan simple como editar archivos JSON.

### Cómo se mide el éxito
| Id | Métrica | Meta | Cómo se verifica |
|---|---|---|---|
| M1 | Concurrencia | 25 clientes conectados 20 minutos sin caídas del servidor | Script de 25 bots (`npm run bots`) y prueba real con personas |
| M2 | Finalización | Al menos 90 % de quienes empiezan llegan al informe final | Hoja `Resumen` del Excel (conectados al inicio y al final) |
| M3 | Participación | Cada jugador completa al menos 8 tareas | Hoja `Ranking` del Excel (tareas por jugador) |
| M4 | Cobertura del equipo | 100 % de cobertura antes de los 20 minutos, o al menos 80 % al terminar | Hoja `Resumen` |
| M5 | Respuesta del sistema | Barra de cobertura actualizada en menos de 1 s; tarea abierta en menos de 500 ms | Pruebas con bots y revisión manual |
| M6 | Resultados | El Excel se descarga con las 4 hojas sin errores | Prueba de aceptación |
| M7 | Calidad del contenido | 100 % de las tareas con `validated: true` antes de la sesión real | Informe de revisión del ingeniero (ver `05_DEVELOPMENT_GUIDELINES.md`) |
| M8 | Reconexión | Un jugador desconectado recupera su partida en menos de 10 s | Prueba manual |

El panel del facilitador muestra en vivo: jugadores conectados, jugando, tareas completadas y cobertura por departamento.

### Dentro del alcance (MVP)
- 1 sala por servidor, hasta 30 jugadores.
- 3 departamentos y 13 controles con banco de evidencias (ver `02_GAME_DESIGN.md`).
- Plantillas de minijuego `classify` (obligatoria) y `recognize`.
- Tutorial corto y tarea de práctica de 30 segundos.
- 2 eventos cooperativos de incidente.
- Puntuación, ranking, podio, reconocimientos y medalla del equipo.
- Exportación a Excel (todos los resultados o solo el podio).
- Efectos de sonido de 8 bits con botón para silenciar.

### Fuera del alcance (por ahora)
Cuentas de usuario, base de datos, varias salas simultáneas, versión móvil, chat, historia o narrativa, avatares que caminan, editor visual de contenido, repositorio en GitHub, créditos del equipo en pantalla. Las plantillas `matrix`, `table_review`, `hotspots` y `sequence` y los 27 controles se añadieron después como fase 2 (ver `06_IMPLEMENTATION_NOTES.md`).

## 5. Características diferenciadoras

1. **Auditoría cooperativa por departamentos:** el equipo se reparte solo mirando las barras de cobertura.
2. **Evidencias aleatorias de un banco:** cada partida es distinta, con pocos registros de contenido.
3. **Dificultad creciente por tarea:** más evidencias, menos tiempo por evidencia y casos más ambiguos.
4. **Retroalimentación educativa inmediata:** cada tarea cierra con el control ISO y por qué importa.
5. **Resultados accionables:** podio, reconocimientos, controles más fallados y un Excel descargable.
6. **Funciona sin internet y sin costo:** servidor local en el campus y solo software libre.

## 6. Restricciones no negociables
1. Gamificación como núcleo del producto.
2. Auditar por departamentos el cumplimiento de los controles más importantes de ISO/IEC 27001:2022.

Todo lo demás se decide para servir a estas dos restricciones.

## 7. Decisiones cerradas
| Tema | Decisión |
|---|---|
| Modo | Cooperativo puro; ranking solo lúdico |
| Movimiento | Por salas (clic), sin caminar ni sincronizar posiciones |
| Tareas | Disponibles para todos; un solo intento; la cobertura sube aunque se falle |
| Nombres de jugadores | Nombres oficiales (no hay filtro de apodos) |
| Resolución | Pantallas de 1600 px de ancho o más (objetivo 1920 × 1080) |
| Plataforma | Navegador de escritorio; servidor local en Windows |
| Tecnologías | Solo software libre (ver `04_TECHNICAL_GUIDELINES.md`) |
| Plazo | 2 días de desarrollo |
| Repositorio | Carpeta local, sin GitHub |
| Contenido | Borrador generado por el equipo y validado por el ingeniero; tareas nuevas las agrega el propietario del proyecto editando JSON |

## 8. Mapa de documentos
| Archivo | Para qué sirve |
|---|---|
| `01_PROJECT_OVERVIEW.md` | Visión, alcance, éxito (este archivo) |
| `02_GAME_DESIGN.md` | Reglas, niveles, puntuación y contenido ISO |
| `03_UI_UX_AND_ASSETS.md` | Identidad visual, pantallas y recursos |
| `04_TECHNICAL_GUIDELINES.md` | Arquitectura, datos, protocolo y seguridad |
| `05_DEVELOPMENT_GUIDELINES.md` | Plan de 2 días, pruebas y aceptación |

## 9. Glosario
- **SGSI:** Sistema de Gestión de Seguridad de la Información (ISO/IEC 27001).
- **Control:** medida de seguridad del Anexo A (por ejemplo, A.8.2).
- **Evidencia:** situación breve que el jugador debe clasificar.
- **Conformidad / no conformidad:** la evidencia cumple o no cumple con el control.
- **Cobertura:** avance del equipo sobre la meta de tareas, por departamento y total.
- **Facilitador:** quien dirige la sesión desde el panel.
- **NPC:** personaje no jugable que da contexto.
