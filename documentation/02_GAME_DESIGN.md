# 02. GAME_DESIGN: Diseño y experiencia del videojuego

> **Actualización (versión SERRANEXO):** el mapa tiene 4 departamentos (Tecnología y TI, Seguridad de la Información, Operaciones, Gerencia General) y 20 controles; las tareas se hacen una vez y en orden; hay no conformidades mayores y menores. Esas reglas sustituyen a lo que este documento dice de SoftCorp, 3 departamentos y 27 controles. Detalle en `06_IMPLEMENTATION_NOTES.md`, decisión 19.


> **Actualización (versión individual):** cada tarea es un caso (situación, registros que se pueden solicitar, decisión y hallazgo redactado con autoevaluación), la persona elige libremente departamento y tarea y cada tarea se hace una vez. Las 6 plantillas de minijuego de este documento ya no existen. Detalle en `06_IMPLEMENTATION_NOTES.md`, decisión 20.

Todos los valores numéricos de este documento viven en `shared/src/constants.ts` y se pueden ajustar sin tocar la lógica.

## 1. Resumen de reglas

- Una sala única con 20 a 25 jugadores (máximo 30) y una partida de 20 minutos.
- El mapa de SoftCorp tiene 3 departamentos. El jugador entra a uno, elige una tarea y la resuelve.
- Una tarea es un conjunto de evidencias que el jugador clasifica como **Cumple**, **No cumple** o **No aplica** respecto a un control ISO.
- Un solo intento por tarea. La retroalimentación llega al terminar la tarea.
- Cada tarea completada suma a la cobertura del departamento, acierte o no el jugador.
- La dificultad sube con cada tarea del jugador.
- El equipo gana la auditoría si la cobertura llega al 100 % antes de los 20 minutos. Si no, la auditoría queda parcial.
- Hay un ranking individual solo lúdico con podio de 3.

## 2. Estados y flujo de la partida

| Estado | Qué ocurre | Duración |
|---|---|---|
| `LOBBY` | Los jugadores entran con su nombre oficial y esperan | Hasta que el facilitador pase a tutorial |
| `TUTORIAL` | 3 diapositivas: cómo se juega, cómo se puntúa, las 3 respuestas | Unos 60 s |
| `PRACTICE` | Tarea de práctica de 30 s (2 evidencias), sin puntos ni cobertura | 30 s por jugador |
| `READY` | El jugador espera al resto | Hasta que el facilitador pulse "Iniciar auditoría" |
| `PLAYING` | Auditoría con reloj de 20:00 | 20 min o hasta cobertura 100 % |
| `ENDED` | Informe del equipo, podio, reconocimientos y descarga de Excel | Hasta cerrar |

Los eventos de incidente son un subestado dentro de `PLAYING` (ver sección 7). El facilitador puede pausar (`PAUSED`) y terminar la partida en cualquier momento. Antes de iniciar (sala y tutorial) también puede ajustar las reglas de la partida (duración, niveles, incidentes, meta de cobertura) desde su panel; los valores de este documento son los de fábrica.

Quien se une durante `PLAYING` va directo al mapa. No se recalcula la meta.

## 3. Escenario y personajes

SoftCorp es una empresa de software ficticia con 3 departamentos. No hay historia: el contexto es una línea al empezar ("Audita SoftCorp antes de que se acabe el tiempo").

| Departamento | Id | Color | Tema del Anexo A | NPC |
|---|---|---|---|---|
| Gestión y Personas | `gestion` | `#B48CFF` | Organizacionales y de personas | Marta, jefa de Talento Humano |
| Seguridad Física (Instalaciones) | `instalaciones` | `#FF9F5A` | Físicos | Ramiro, jefe de Seguridad Física |
| Tecnología | `tecnologia` | `#4FE0D0` | Tecnológicos y gestión de incidentes | Ivana, líder de TI |

### Personajes no jugables (NPC)
- Cada NPC está de pie en su departamento, con el mismo estilo de sprite que los auditores y un globo de diálogo.
- Al entrar al departamento dice **1 o 2 líneas** de bienvenida.
- Cada tarea puede traer un `npcLine` de **1 o 2 líneas** que da contexto a la situación.

Ejemplos (a validar):
- Marta: "Esta semana se fue un compañero del equipo. Revisa qué pasó con sus accesos."
- Ramiro: "Hoy sacaron un equipo viejo de la oficina. ¿Se borró antes de salir?"
- Ivana: "Los servidores no se han actualizado en un tiempo. Mira qué ven tus ojos de auditor."

## 4. Mecánicas

### 4.1 Movimiento por salas
El jugador hace clic en un departamento ("ENTRAR") y su avatar se coloca allí. No hay caminar ni sincronización de posición. El servidor solo guarda en qué departamento está cada jugador, para mostrar los avatares.

### 4.2 Elegir tarea
Al entrar a un departamento se abre una lista de tarjetas, una por control disponible (en el MVP, 4 por departamento). Cada tarjeta muestra el número del control, su nombre y cuántas veces se ha hecho. Todos pueden hacer cualquier tarea, las veces que quieran.

### 4.3 Plantilla `classify` (obligatoria en el MVP)
- Aparecen las evidencias una por una (por ejemplo, "Evidencia 2 de 4").
- El jugador arrastra la evidencia a una de las 3 casillas o pulsa las teclas 1, 2 o 3.
- Hay un temporizador para toda la tarea. Las evidencias sin responder al agotarse el tiempo cuentan como incorrectas.
- Al terminar se muestra el resultado: por cada evidencia, la respuesta del jugador, la correcta y el motivo (`why`).

### 4.4 Plantilla `recognize` (prioridad 1)
- Se muestra un escenario breve y 4 opciones de controles del mismo departamento (número y nombre).
- El jugador elige el control al que corresponde el escenario.
- Mismo temporizador, intento único y pantalla de resultado que `classify`.

### 4.5 Plantillas adicionales (fase 2, implementadas)
Todas comparten las reglas de las demás tareas: un solo intento, temporizador para toda la tarea, evidencias sorteadas del banco y resultado al final. Se responden **por partes** y se confirman con el botón CONFIRMAR (o Enter). Una evidencia solo cuenta como acierto si **todas** sus partes son correctas.

| Plantilla | Qué hace el jugador | Respuesta correcta |
|---|---|---|
| `matrix` (Emparejar) | Une cada situación (fila) con el control que le corresponde (2 a 4 controles por evidencia) | Todas las filas con su control |
| `table_review` (Revisar tabla) | Lee una tabla (cuentas, accesos, registros) y marca las filas que no cumplen | Exactamente el conjunto de filas con problema |
| `hotspots` (Inspeccionar) | Mira una escena de oficina con 4 a 8 objetos y marca los que son un problema | Exactamente el conjunto de objetos con problema |
| `sequence` (Ordenar) | Pulsa los pasos de un proceso, que llegan mezclados, en el orden correcto | El orden exacto |

Como cada evidencia es más pesada, estas tareas muestran **menos evidencias y dan más tiempo en total** (`TEMPLATE_PROFILES` en `shared/src/constants.ts`):

| Plantilla | Evidencias (nivel 1 / 2 / 3) | Tiempo de la tarea (nivel 1 / 2 / 3) |
|---|---|---|
| classify, recognize | 3 / 4 / 5 | 54 / 60 / 60 s |
| matrix, table_review | 2 / 2 / 3 | 81 / 90 / 90 s |
| hotspots | 2 / 2 / 3 | 76 / 84 / 84 s |
| sequence | 2 / 2 / 3 | 70 / 78 / 78 s |

Contenido de ejemplo: una tarea por plantilla (`tec-emparejar`, `tec-revisar-tabla`, `ins-inspeccion`, `ges-ordenar-pasos`), cada una con 8 evidencias (3 / 3 / 2 por dificultad).

### 4.6 Selección de evidencias
Cada control tiene un banco de al menos 8 evidencias con `difficulty` 1, 2 o 3 (reparto 3 / 3 / 2). Al abrir una tarea, el servidor sortea evidencias así:
1. Prefiere evidencias del nivel actual del jugador y completa con niveles inferiores.
2. No repite evidencias que ese jugador ya vio, hasta agotar el banco.
3. Mezcla las respuestas: no debe caer toda la selección en la misma categoría.

## 5. Progresión y dificultad

La dificultad se calcula por jugador según cuántas tareas (no de práctica ni de incidente) ya completó. Empieza en intermedio y sube sola, para generar criticidad.

| Nivel | Nombre | Tareas del jugador | Evidencias | Tiempo por tarea | Tipo de evidencias |
|---|---|---|---|---|---|
| 1 | Intermedio | 1 a 4 | 3 | 54 s | Claras, una sola idea |
| 2 | Avanzado | 5 a 8 | 4 | 60 s | Hay que leer el detalle |
| 3 | Crítico | 9 en adelante | 5 | 60 s | Zonas grises y detalles que cambian la respuesta |

El nivel se muestra en la tarjeta de tarea y en la barra superior con un texto corto ("Nivel: Avanzado"). Al subir de nivel aparece un aviso de 2 segundos.

## 6. Cobertura

- Meta total `T = jugadores conectados al iniciar × 10` tareas.
- Reparto por departamento: Tecnología 40 %, Gestión y Personas 35 %, Seguridad Física 25 % (la última toma el resto para sumar `T`).
- Cada tarea completada suma 1 al departamento donde se hizo, aunque el jugador falle.
- Lo que supere la meta de un departamento sigue dando puntos al jugador, pero no suma cobertura.
- `cobertura = min(1, (Σ min(completadas_d, meta_d) + bono_incidentes) / T)`.
- La barra total y las 3 barras por departamento se muestran en todo momento.
- Si la cobertura llega al 100 % la partida termina antes y se declara **auditoría completa**.

## 7. Eventos cooperativos de incidente

- Ocurren **2 veces por partida**, en los minutos 6:00 y 13:00 del reloj de auditoría.
- Aparece un aviso global: "Alerta de incidente: hacen falta 3 auditores en Tecnología. Quedan 01:30".
- Se resuelve cuando **3 jugadores distintos** completan, dentro de 90 s, una tarea de incidente (3 evidencias del control A.5.26, nivel 2, 45 s).
- Éxito: bono de cobertura de 3 % de `T` y +150 puntos para quienes participaron.
- Fracaso: no pasa nada grave; solo no se obtiene el bono.
- Las tareas de incidente no cuentan para el nivel del jugador ni para la meta de Tecnología.
- Cada jugador puede aportar a lo sumo una tarea de incidente por evento.

## 8. Puntuación, ranking y recompensas

### 8.1 Puntos por tarea
```
puntos = 100 × d × p × (1 + 0,5 × tr / tL)
```
- `d`: nivel de dificultad del jugador en esa tarea (1, 2 o 3).
- `p`: precisión de la tarea, entre 0 y 1 (evidencias correctas / evidencias totales).
- `tr`: tiempo restante al terminar la tarea; `tL`: tiempo límite de la tarea.
- Si el jugador respondió en menos de 0,8 s por evidencia en promedio, no recibe bono de velocidad (`tr` se toma como 0).
- La práctica no da puntos.

### 8.2 Ranking y podio
- Se ordena por puntos totales. Desempate: mayor precisión total y luego menor tiempo total.
- El podio muestra los 3 mejores con nombre, puntos y precisión. El ranking completo queda visible para todos.
- El ranking es solo lúdico: no se usa para notas.

### 8.3 Reconocimientos adicionales
| Reconocimiento | Se otorga a |
|---|---|
| Ojo de águila | Quien clasificó correctamente más evidencias de "No cumple" |
| Rayo | Menor tiempo medio por tarea, entre quienes tienen precisión de al menos 80 % y 5 tareas o más |
| Todoterreno | Mayor número de tareas en el departamento donde menos hizo (desempate: total de tareas) |
| Francotirador | Mayor precisión con un mínimo de 8 tareas |
| Espíritu de equipo | Más participaciones en eventos de incidente |

Cada reconocimiento se muestra en la pantalla final (el mockup muestra 3 como ejemplo; deben mostrarse los 5 si el espacio lo permite).

### 8.4 Medalla del equipo
Según la precisión promedio del equipo: **Oro** de 85 % en adelante, **Plata** de 70 % a menos de 85 %, **Bronce** por debajo de 70 %.

## 9. Controles ISO del juego

Todos los títulos son una paráfrasis en español y **deben ser validados por el ingeniero** contra el texto oficial de ISO/IEC 27001:2022 y 27002:2022. El texto de las normas tiene derechos de autor: el juego solo cita números y títulos y redacta sus propias evidencias.

### 9.1 Los 27 controles del alcance completo
**Gestión y Personas:** A.5.1 Políticas de seguridad de la información · A.5.9 Inventario de información y activos asociados · A.5.12 Clasificación de la información · A.5.19 Seguridad de la información en relaciones con proveedores · A.5.20 Seguridad de la información en los acuerdos con proveedores · A.5.34 Privacidad y protección de datos personales · A.5.36 Cumplimiento de políticas y normas · A.6.1 Selección de personal · A.6.3 Concienciación, educación y formación · A.6.5 Responsabilidades tras terminar o cambiar el empleo · A.6.6 Acuerdos de confidencialidad.

**Seguridad Física:** A.7.2 Entrada física · A.7.4 Monitoreo de la seguridad física · A.7.7 Escritorio y pantalla limpios · A.7.10 Medios de almacenamiento · A.7.14 Eliminación o reutilización segura de equipos.

**Tecnología:** A.5.15 Control de acceso · A.5.24 Planificación y preparación de la gestión de incidentes · A.5.26 Respuesta a incidentes de seguridad · A.8.2 Derechos de acceso privilegiado · A.8.5 Autenticación segura · A.8.7 Protección contra malware · A.8.8 Gestión de vulnerabilidades técnicas · A.8.13 Copia de seguridad · A.8.15 Registro de eventos · A.8.28 Codificación segura · A.8.32 Gestión de cambios.

### 9.2 Los 13 controles del MVP
| Departamento | Control | Qué busca el auditor (paráfrasis) |
|---|---|---|
| Gestión y Personas | A.5.1 | Que exista una política aprobada por la dirección, comunicada al personal y revisada cada cierto tiempo |
| Gestión y Personas | A.5.19 y A.5.20 | Que los proveedores con acceso a información tengan requisitos y acuerdos de seguridad firmados y vigilados |
| Gestión y Personas | A.6.3 | Que el personal reciba formación y recordatorios sobre seguridad acordes a su rol |
| Gestión y Personas | A.6.5 | Que las responsabilidades que siguen vigentes al salir o cambiar de puesto (como la confidencialidad) estén definidas, se comuniquen y se hagan cumplir. Retirar accesos y devolver activos son A.5.18 y A.5.11 |
| Seguridad Física | A.7.2 | Que las áreas seguras tengan control de entrada (tarjetas, registro de visitantes) |
| Seguridad Física | A.7.4 | Que haya vigilancia para detectar accesos físicos no autorizados (cámaras, alarmas) |
| Seguridad Física | A.7.7 | Que no queden papeles, claves o pantallas a la vista cuando alguien se ausenta |
| Seguridad Física | A.7.14 | Que los equipos que se desechan o reutilizan se borren de forma segura antes |
| Tecnología | A.5.15 | Que existan reglas de acceso según la necesidad de saber y el mínimo privilegio, y que se apliquen. Aprobar y revisar los accesos concretos es A.5.18 |
| Tecnología | A.8.2 | Que las cuentas con más poder sean pocas, personales y revisadas |
| Tecnología | A.8.8 | Que las vulnerabilidades se detecten, evalúen y corrijan a tiempo (parches) |
| Tecnología | A.8.13 | Que existan copias de seguridad y se pruebe que se pueden restaurar |
| Evento de incidente | A.5.26 | Que los incidentes se atiendan con un procedimiento definido y se registren |

El resto de los 27 controles correspondía a la fase 2. **Ya están implementados** (un banco de 8 evidencias por control, en borrador): ver `06_IMPLEMENTATION_NOTES.md`.

## 10. Contenido: bancos de evidencias

### 10.1 Reglas de redacción (el borrador lo genera el equipo; lo valida el ingeniero)
1. Cada control tiene **al menos 8 evidencias**: 3 de `difficulty` 1, 3 de 2 y 2 de 3.
2. Reparto de respuestas aproximado por control: 40 % `conformidad`, 45 % `no_conformidad` y 15 % `no_aplica`.
3. Cada evidencia son **1 o 2 frases** en español, ambientadas en una empresa de software.
4. Nivel 1: una sola idea clara. Nivel 2: un detalle que hay que leer. Nivel 3: zonas grises (cumple parcialmente, falta un dato clave).
5. Cada evidencia lleva un `why` de una línea que explica la respuesta.
6. No copiar texto de la norma. Citar solo el número del control.
7. Todo nace con `"validated": false`. Solo el ingeniero lo cambia a `true`.

### 10.2 Ejemplo de tarea `classify`
```json
{
  "id": "tec-a82-privilegios",
  "department": "tecnologia",
  "controlIds": ["A.8.2"],
  "template": "classify",
  "title": "Cuentas con privilegios",
  "npcLine": "Ivana: «Revisa quién puede tocar los servidores y cómo queda registrado».",
  "categories": ["conformidad", "no_conformidad", "no_aplica"],
  "evidences": [
    { "id": "A82-01", "text": "Los desarrolladores comparten la cuenta admin con una contraseña común.", "answer": "no_conformidad", "difficulty": 1, "why": "Una cuenta compartida no permite saber quién hizo cada cambio.", "validated": false },
    { "id": "A82-02", "text": "Cada trimestre se revisan las cuentas con privilegios y se retiran las innecesarias.", "answer": "conformidad", "difficulty": 1, "why": "Se revisa y se limita el acceso con más poder.", "validated": false },
    { "id": "A82-03", "text": "Los administradores usan su cuenta personal con permisos elevados y cada uso queda registrado.", "answer": "conformidad", "difficulty": 2, "why": "Las cuentas son individuales y hay trazabilidad.", "validated": false }
  ]
}
```

### 10.3 Ejemplo de tarea `recognize`
```json
{
  "id": "gestion-reconocer-01",
  "department": "gestion",
  "controlIds": ["A.5.1", "A.5.19", "A.6.3", "A.6.5"],
  "template": "recognize",
  "title": "¿Qué control es?",
  "evidences": [
    { "id": "REC-01", "text": "Un empleado renunció hace un mes y su usuario sigue activo en el correo.", "options": ["A.5.1", "A.5.19", "A.6.3", "A.6.5"], "answer": "A.6.5", "difficulty": 1, "why": "Al terminar el empleo se deben retirar los accesos.", "validated": false }
  ]
}
```

## 11. Referencias de videojuegos
| Juego | Qué se toma |
|---|---|
| Among Us | Recorrer salas, completar tareas cortas y una barra de progreso compartida. No se usan su nombre, personajes ni arte |
| Overcooked | Cooperación bajo presión de tiempo, con equipo repartiéndose el trabajo |
| Papers, Please | Revisar documentos y decidir rápido si cumplen, con consecuencias inmediatas |

## 12. Pendiente de definir por el equipo
Texto exacto del tutorial (3 diapositivas), nombre final de cada tarjeta de tarea y diálogos finales de los NPC. El agente puede proponer un borrador en español y el equipo lo ajusta.
