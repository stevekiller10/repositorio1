# 03. UI_UX_AND_ASSETS: Diseño visual y recursos

Todo el texto visible está en español. El nombre del juego sale de `GAME_NAME` (`shared/src/constants.ts`).

## 1. Identidad visual y dirección artística

**Concepto:** pixel art de oficina nocturna. Paneles oscuros con bordes gruesos y sombra dura, acentos de color con significado y cero degradados.

### 1.1 Paleta (tokens en `client/src/styles/tokens.css`)
| Token | Hex | Uso |
|---|---|---|
| `--color-night` | `#14182B` | Fondo general |
| `--color-panel` | `#1E2440` | Paneles |
| `--color-panel-2` | `#262D52` | Superficies secundarias |
| `--color-edge` | `#3A4270` | Bordes de paneles |
| `--color-shadow` | `#0B0E1C` | Sombras y contornos duros |
| `--color-cream` | `#F4F1E8` | Texto principal |
| `--color-soft` | `#AEB4D6` | Texto secundario |
| `--color-time` | `#FFC857` | Tiempo, acento y alertas |
| `--color-ok` | `#5BE37D` | Cumple |
| `--color-bad` | `#FF6B81` | No cumple |
| `--color-na` | `#5AB8FF` | No aplica |
| `--color-gestion` | `#B48CFF` | Gestión y Personas |
| `--color-instalaciones` | `#FF9F5A` | Seguridad Física |
| `--color-tecnologia` | `#4FE0D0` | Tecnología |

Sombras de botón por color: ámbar `#B8861B`, verde `#2F8F47`, rojo `#A83A4D`, azul `#2F6FA3`, morado `#6B4FA8`, naranja `#A8612B`.

### 1.2 Tipografía
- **Press Start 2P:** solo títulos y etiquetas cortas (9 a 28 px).
- **Pixelify Sans:** texto de lectura (mínimo 16 px).
- Ambas son de licencia libre (SIL OFL; verificar). **Se instalan en local** con los paquetes `@fontsource/press-start-2p` y `@fontsource/pixelify-sans`. Los mockups cargan Google Fonts por comodidad, pero el juego **no debe depender de internet**.

### 1.3 Reglas de estilo
1. Píxeles nítidos: sin suavizado, sin degradados ni sombras difusas. Imágenes con `image-rendering: pixelated`.
2. Cuadrícula de 4 px. Bordes de 4 px y sombra dura `0 4px 0 0 #0B0E1C`.
3. Esquinas rectas (sin `border-radius`).
4. Cumple, no cumple y no aplica se distinguen por **icono, texto y color**, nunca solo por color. Iconos: check (cumple), cruz (no cumple), guion (no aplica), dibujados con rectángulos SVG de 8 × 8 y `shape-rendering="crispEdges"`.
5. Colores de texto con contraste suficiente: `--color-cream` sobre `--color-panel` y texto oscuro `#0B0E1C` sobre los acentos.
6. Sin emojis. Iconos como SVG de píxeles.

## 2. Resolución y escenario

- Los mockups están diseñados en un **escenario de 1280 × 720 px (16:9)**.
- El cliente dibuja ese escenario y lo **escala con `transform: scale()`** para llenar la ventana manteniendo la proporción (`escala = min(ancho/1280, alto/720)`), centrado, con fondo `--color-night` en las franjas sobrantes.
- Objetivo: 1920 × 1080 (escala 1,5). Mínimo soportado: ancho de ventana de 1600 px.
- Los sprites y iconos se dibujan en SVG o en cuadrículas CSS para que escalen sin desenfoque.

## 3. Pantallas y navegación

### 3.1 Mapa de navegación
```
S01 Entrada -> S02 Espera -> S03 Tutorial -> S04 Práctica -> S05 Mapa
S05 Mapa <-> S06 Lista de tareas del departamento -> S07 Minijuego -> S08 Resultado de tarea -> S05 Mapa
S09 Alerta de incidente (superposición en cualquier momento de PLAYING)
S05 Mapa -> S10 Informe y podio (al terminar)
Facilitador: S11 Panel   |   Proyección: S12 Pantalla compartida
```
Rutas: `/` jugador, `/facilitador` (pide PIN) y `/proyeccion` (solo lectura).

### 3.2 Especificación por pantalla
| Id | Pantalla | Contenido | Mockup |
|---|---|---|---|
| S01 | Entrada | Campo "Nombre oficial" (máx. 40 caracteres), botón "ENTRAR". Si el nombre ya existe, se agrega " (2)" | No (usar la guía de estilo) |
| S02 | Espera | Lista de compañeros conectados y mensaje "Esperando al facilitador" | No |
| S03 | Tutorial | 3 diapositivas: cómo se juega, las 3 respuestas, cómo se puntúa. Botones "SIGUIENTE" | No |
| S04 | Práctica | Igual que S07 con 2 evidencias, 30 s y etiqueta "PRÁCTICA, SIN PUNTOS"; luego "LISTO" | Basada en S07 |
| S05 | Mapa de SoftCorp | Barra superior, 3 departamentos con avatares, barras de cobertura y alerta de incidente | **Sí:** `Mapa.dc.html` |
| S06 | Lista de tareas | Panel sobre el mapa con globo del NPC (1 o 2 líneas) y una tarjeta por control (número, nombre, nivel, veces hechas) | No (usar estilo de paneles y botones) |
| S07 | Minijuego | Ayuda del control, evidencia, tres casillas de respuesta, temporizador y progreso | **Sí:** `Minijuego.dc.html` |
| S08 | Resultado de tarea | Por evidencia: respuesta del jugador, correcta y motivo; puntos ganados; botón "CONTINUAR" | No |
| S09 | Alerta de incidente | Banner ámbar con icono "!", texto y cuenta atrás; botón "IR A TECNOLOGÍA" | Parcial (banner en el Mapa) |
| S10 | Informe y podio | Estado y medalla, podio, reconocimientos, precisión por departamento y controles con más errores | **Sí:** `Podio.dc.html` |
| S11 | Panel del facilitador | Conectados, estado, botones (tutorial, iniciar, pausar, terminar) y botones de Excel | No |
| S12 | Proyección | Mapa y barras de cobertura sin respuestas; al final, podio | Igual que S05 |

Las pantallas sin mockup deben seguir la misma guía (paleta, tipografía, paneles, botones y chips) de forma coherente.

### 3.3 Detalles de interacción
- **Movimiento:** clic en "ENTRAR" de un departamento; el avatar aparece allí. El departamento actual muestra "ESTÁS AQUÍ".
- **Responder:** arrastrar la evidencia a una casilla, o teclas 1, 2 y 3, o clic en la casilla. Siempre hay alternativa sin arrastrar.
- **Temporizador:** barra y cifra en ámbar; en los últimos 10 s parpadea suavemente (respetar `prefers-reduced-motion`).
- **Barras de cobertura:** bloques de píxeles; los bloques se llenan con una animación corta.
- **Subida de nivel:** aviso de 2 s ("Nivel: Avanzado").
- **Nombre en el mapa:** hasta 18 caracteres con puntos suspensivos; el nombre completo se ve en el podio.
- **Avatares:** el propio jugador se marca con etiqueta ámbar "(tú)".
- **Sin hover crítico:** todo funciona con clic o teclado.

### 3.4 Accesibilidad
- Todo botón es un `<button>` real; foco visible con contorno ámbar de 4 px.
- Tamaño mínimo de texto de lectura: 16 px.
- Estados no dependen solo del color.
- Iconos decorativos con `aria-hidden="true"`.
- Respetar `prefers-reduced-motion`.

## 4. Referencias gráficas
- **Mockup en lienzo de diseño:** "Operación 27001: estilo visual (mockup)" (guía de estilo, mapa, minijuego e informe). Exportar capturas y guardarlas en `docs/mockups/` para que el agente las use como referencia.
- Referencias de estilo: oficinas en pixel art de juegos de gestión y la estética de tareas por salas de Among Us (solo como inspiración de composición, sin copiar su arte).

## 5. Recursos visuales y audiovisuales

### 5.1 Reglas de licencias
- Solo recursos de licencia libre: **CC0** o equivalente. Si es CC-BY, registrar la atribución en `docs/ASSETS_LICENSES.md` (aunque no haya créditos en pantalla, el archivo es obligatorio).
- Fuentes sugeridas: Kenney (CC0), OpenGameArt y itch.io (revisar la licencia de cada paquete). Verificar siempre.
- Los sprites del mockup (avatares, servidor, escritorios) son figuras simples de código y se pueden usar como marcadores de posición.

### 5.2 Lista de recursos
| Recurso | Estado | Notas |
|---|---|---|
| Avatares de auditor (16 × 16, 4 a 6 paletas) | Del mockup, sustituible | Mismo esquema de rectángulos SVG |
| NPC (3) | A crear | Mismo estilo que los avatares, con globo de diálogo de panel |
| Mobiliario de departamentos | Del mockup | Escritorios, monitores, servidores, caja fuerte, pizarra |
| Iconos (check, cruz, guion, "!", medallas) | Del mockup | SVG de píxeles |
| Fuentes | Paquetes `@fontsource` | Instalar en local |
| Efectos de sonido | A conseguir | Ver 5.3 |
| Música | Opcional | Una pista suave en bucle, CC0, volumen bajo |

### 5.3 Sonido (8 bits, suave, con botón de silencio)
| Evento | Sonido |
|---|---|
| Clic o selección | Tick corto |
| Entrar a un departamento | Paso breve |
| Respuesta registrada | Pip neutro (no revela si acertó) |
| Resultado correcto / incorrecto | Dos tonos distintos, suaves |
| Últimos 10 s | Tictac discreto |
| Alerta de incidente | Dos pitidos |
| Incidente resuelto | Arpegio corto |
| Subida de nivel | Escala ascendente |
| Podio | Fanfarria breve |

- Botón de silencio visible en todas las pantallas, con el estado guardado en `localStorage` (`auditas.muted`).
- Volumen por defecto bajo. Los sonidos se pueden generar con una herramienta libre como jsfxr o tomar de paquetes CC0.
- Los sonidos no arrancan hasta el primer clic del usuario (restricción de los navegadores).

## 6. Textos de la interfaz
Todo el texto visible se guarda en `client/src/i18n/es.ts` como un solo diccionario (por ejemplo `es.buttons.enter = "ENTRAR"`), para poder revisarlo y corregirlo en un solo lugar.

## 7. Estructura de assets
```
client/public/assets/
  sprites/    avatars, npcs, furniture
  icons/
  audio/      sfx, music
assets/Images/   (mockups de referencia)
docs/ASSETS_LICENSES.md
```
