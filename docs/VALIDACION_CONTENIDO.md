# Registro de validación del contenido

| Dato | Valor |
|---|---|
| Fecha | 25 de noviembre de 2026 |
| Quién validó | Claude (asistente de IA), a pedido del propietario del proyecto, en lugar del ingeniero |
| Referencia | ISO/IEC 27000:2018 (vocabulario), ISO/IEC 27001:2022 (Anexo A) e ISO/IEC 27002:2022 (propósito y guía de cada control) |
| Alcance | 27 controles (`content/controls.json`) y 288 evidencias de 36 tareas (`content/tasks/*.json`) |
| Resultado | 47 evidencias y 6 resúmenes corregidos; 288 de 288 evidencias con `"validated": true`; `npm run validate:content -- --strict` sin errores |

## Limitaciones (léelas antes de usar el contenido)

- La revisión se hizo con el conocimiento del modelo sobre las normas, **sin acceso al texto oficial**, que tiene derechos de autor. Los títulos de los controles son paráfrasis en español, no la traducción oficial (UNE-EN ISO/IEC 27002:2022).
- No reemplaza la revisión de un auditor o un implementador certificado. Si alguna persona con esa formación puede revisar una muestra (por ejemplo, las evidencias de dificultad 3, que son las más ambiguas), conviene hacerlo antes de la sesión.
- Las evidencias son situaciones ficticias redactadas por el equipo. No se copió texto de las normas.

## Criterios

1. Que el número y el título de cada control coincidan con ISO/IEC 27002:2022.
2. Que cada evidencia trate sobre el propósito de **su** control y no de uno vecino. Un auditor debe poder citar ese control como el principal.
3. Que la respuesta (Cumple, No cumple, No aplica, o el control correcto en las plantillas de reconocer y emparejar) sea defendible y que el motivo (`why`) la explique sin contradicciones.
4. Que «No aplica» describa una situación sin relación con el control revisado.
5. Que cada evidencia conserve su dificultad y su tipo de respuesta, para no alterar el equilibrio del juego.

## Correcciones hechas

### Atribuciones a un control vecino

| Control del juego | Qué se corrigió | Dónde iba en realidad |
|---|---|---|
| A.6.5 Responsabilidades tras terminar o cambiar el empleo | El banco trataba de quitar accesos y devolver equipos. Ahora trata de las responsabilidades que siguen vigentes (confidencialidad) y de que se definan, se comuniquen y se hagan cumplir, también con contratistas y en los cambios de puesto. Se rehízo el resumen, A65-01 a A65-05, A65-07, A65-08, RG-01 y RG-05 | A.5.18 Derechos de acceso y A.5.11 Devolución de activos |
| A.5.15 Control de acceso | Aprobar solicitudes y revisar accesos, o un usuario genérico compartido. Ahora son reglas de acceso (necesidad de saber, mínimo privilegio, cobertura de sistemas, coherencia físico-lógico). Se rehízo el resumen, A515-02, -03, -05, -07, -08, RT-06, TB-01 y MX-07 (fila c) | A.5.18 Derechos de acceso y A.5.16 Gestión de identidades |
| A.8.15 Registro de eventos | La hora desajustada de los servidores. Ahora son registros incompletos o no protegidos. Se rehízo el resumen, A815-07, TB-08 y MX-07 (fila d) | A.8.17 Sincronización de relojes |
| A.5.12 Clasificación de la información | Etiquetas que se pierden, canales de envío, documentos sin etiqueta. Ahora es el esquema, el dueño, el criterio de confidencialidad, integridad y disponibilidad y la revisión. Se rehízo el resumen, A512-01, -03, -04, -05, -07, -08, RG2-05 y SQ-05 | A.5.13 Etiquetado y A.5.14 Transferencia de información |
| A.8.5 Autenticación segura | Calidad de las contraseñas y su almacenamiento. Ahora es contraseña en claro por la red, segundo factor, verificación adaptada al riesgo y cierre de sesiones. Se rehízo el resumen, A85-02, A85-08, RT2-01 y MX-02/MX-03 | A.5.17 Información de autenticación |
| A.5.26 Respuesta a incidentes | Lecciones aprendidas, empleado que no reporta, no saber a quién llamar. Ahora es seguir el procedimiento, contener, escalar y comunicar. Se rehízo A526-01, -03, -08 y se aclaró A526-05 | A.5.27 Aprendizaje de los incidentes, A.6.8 Notificación de eventos y A.5.24 Preparación |
| A.5.36 Cumplimiento de políticas | Falta de independencia del revisor. Ahora es la falta de revisiones técnicas de los sistemas. Se rehízo A536-07 | A.5.35 Revisión independiente |
| A.8.28 Codificación segura | Análisis de amenazas y pruebas de seguridad. Ahora son reglas de codificación verificadas en la revisión de código. Se rehízo A828-08 y MX-08 (fila d) | A.8.25 Ciclo de vida de desarrollo seguro y A.8.29 Pruebas de seguridad |
| A.7.14 Eliminación de equipos | Discos sueltos en la basura (eso es un medio de almacenamiento). Ahora son equipos con sus discos. Se rehízo A714-02, A714-03 y RI-03 | A.7.10 Medios de almacenamiento |

### Motivos aclarados (la respuesta no cambia)

- **PRV-05 y PRV-08:** volver a evaluar al proveedor durante la relación se mantiene en A.5.19, con la nota «ver también A.5.22».
- **A526-05:** conservar la evidencia, con la nota «ver también A.5.28».
- **SQ-01, SQ-02 y SQ-07:** los procesos de salida, contratación y cambio de puesto mezclan pasos de varios controles. El motivo ahora indica cuál corresponde a cada uno (A.5.11, A.5.18, A.6.1, A.6.2, A.6.5 y A.6.6).

## Solapamientos aceptados a propósito

Algunas evidencias tocan dos controles. Se dejaron en el control del juego porque es el que un auditor citaría primero en ese contexto, y su motivo lo explica:

- **A534-04:** acceso restringido a datos personales; es A.5.34, con apoyo de A.5.15.
- **A61-07:** cuidado de los datos del candidato en la verificación; A.6.1 pide tener en cuenta la legislación de privacidad.
- **A88-07:** el inventario de software como requisito para gestionar vulnerabilidades; lo pide la guía de A.8.8.
- **HS-04 y HS-08:** las escenas de inspección mezclan objetos de A.7.2, A.7.4 y A.7.10. El jugador marca problemas sin elegir el control, y la estadística se atribuye al control principal de la escena.

## Cómo volver a validar

- Si se cambia una evidencia, se pone `"validated": false`, se revisa y se vuelve a marcar.
- `npm run validate:content -- --strict` debe pasar antes de cada sesión.
- La copia del contenido anterior a esta revisión no forma parte del proyecto. Para comparar, usa el historial de tu respaldo de la carpeta.

## Versión SERRANEXO (contenido nuevo)

El contenido de SoftCorp descrito arriba fue **sustituido** por el de SERRANEXO Software S.A.S. (20 tareas, un incidente y una práctica; 189 evidencias), a partir del documento de configuración «ISO27001_AnexoA_actividades_videojuego» (fichas de los controles, activos ACT-01 a 07 y riesgos R-01 a 05).

- **Quién lo redactó y validó:** cuatro agentes de IA (uno por departamento) lo escribieron con una segunda lectura crítica contra el control; después el asistente revisó la muestra marcada como dudosa y reemplazó dos evidencias ambiguas (SEG1-09 y TEC2-09). Todas llevan `validated: true`. **Nadie con formación en ISO 27001 lo ha revisado**: conviene hacerlo antes de usarlo con calificación real.
- **Controles diseñados sin ficha:** A.5.4, A.5.31, A.5.35 y A.5.36 (Gerencia) no están en el documento; se redactaron a partir de ISO/IEC 27002:2022 sin acceso al texto oficial.
- **Reglas de la empresa, no de ISO:** varias tablas y secuencias enuncian reglas propias de SERRANEXO (compromiso firmado en la primera semana, capacitación anual, orden de una ruta urgente, equivalencias de valores). Cada texto lo dice, pero un revisor puede discrepar.
- **Puntos que los agentes marcaron para revisar:** orden de los pasos de las secuencias (TEC3-05, SEG4-07/08, OPE5-02/07/08), los `no_aplica` de las tareas de clasificar (TEC2-07, TEC4, OPE1, OPE3) y las matrices de Gerencia (GER5, en especial GER5-09).
- **Límites:** sin el texto oficial de la norma; las evidencias de dificultad 3 son las más expuestas a más de una lectura razonable.

## Segunda versión del contenido SERRANEXO (casos para razonar)

Al pasar a la modalidad individual se **reescribió todo** el contenido de SERRANEXO: 20 tareas, un incidente y una práctica, 109 casos. Cada caso trae una situación general, 3 o 4 registros de la empresa (1 o 2 clave), la decisión correcta, por qué, el hallazgo correcto y 3 hallazgos incorrectos (opción múltiple de 4).

- **Quién lo redactó y validó:** cuatro agentes de IA (uno por departamento) lo escribieron con una segunda lectura crítica; el asistente comprobó que todo cumple el esquema (`npm run validate:content -- --strict`). Todas las evidencias llevan `validated: true`. **Nadie con formación en ISO 27001 lo ha revisado**; la revisión de la versión anterior (47 evidencias corregidas) no aplica a este contenido.
- **Controles diseñados sin ficha:** A.5.4, A.5.31, A.5.35 y A.5.36 (Gerencia) salen de ISO/IEC 27002:2022 sin acceso al texto oficial.
- **Decisiones que merecen una segunda opinión** (las marcaron los agentes): los casos de dificultad 3 que dependen de una excepción vigente o de un matiz de fechas (TEC1-04, TEC2-04, TEC3-04, TEC4-04, TEC5-04, OPE2-05, OPE3-05, OPE4-05, OPE5-05, SEG4-05); los `no_aplica` que separan controles vecinos (TEC1-05, TEC3-05, GER1-04, GER2-04, GER3-04, PRA-03); si la falta de formación del rol (SEG4-03, SEG4-05) es incumplimiento de A.6.3; y las reglas internas de SERRANEXO que aparecen en los registros (rama de liberación protegida, retención de 24 y 36 meses, memorando GG-12, personal de 17 personas) y que no son exigencias de la norma.
- **Opción múltiple (tercera versión):** se acortaron las situaciones a una frase general y cada caso trae `finding` + 3 `distractors`. Los agentes igualaron la longitud y la forma de las opciones (el correcto no es el más largo) y cada distractor falla por un motivo distinto (conclusión opuesta, registro mal leído o acción inadecuada). **Conviene una lectura humana de los distractores**: es donde más fácil se cuela una opción también defendible. Los agentes señalaron para revisar: los distractores que alteran un dato de un registro (SEG1-02, SEG2-04, SEG3-04), los de «no resuelto / no independiente» en GER4-04 y GER5-05, y los `no_aplica` (el hallazgo correcto cita otro control, lo que puede dar pistas).
- **Límite del diseño:** las opciones se califican solas, pero un jugador puede acertar por descarte sin haber razonado; por eso los registros consultados y la decisión también pesan en la nota.
