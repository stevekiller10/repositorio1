# Licencias de recursos

Todo recurso nuevo debe registrarse aquí (aunque no haya créditos en pantalla).

## Recursos visuales y de audio

| Recurso | Origen | Licencia | Notas |
|---|---|---|---|
| Avatares de auditor y NPC (12 × 14 px) | Dibujados con código SVG en `client/src/components/Avatar.tsx` | Propio del proyecto | Marcadores de posición sustituibles |
| Mobiliario de los departamentos | Dibujado con código SVG en `client/src/components/Scenes.tsx` | Propio del proyecto | Marcadores de posición sustituibles |
| Iconos (check, cruz, guion, "!", documento, altavoz) | Matrices de píxeles en `client/src/components/Icons.tsx` | Propio del proyecto | |
| Efectos de sonido de 8 bits | Sintetizados en el navegador con Web Audio (`client/src/audio/sfx.ts`) | Propio del proyecto | No hay archivos de audio ni música |
| Mockups de referencia | Están en `assets/Images/` | Propios del proyecto | Solo referencia de diseño; no se sirven al jugador |

## Tipografías (instaladas en local, sin internet)

| Fuente | Paquete | Licencia |
|---|---|---|
| Press Start 2P | `@fontsource/press-start-2p` | SIL Open Font License 1.1 |
| Pixelify Sans | `@fontsource/pixelify-sans` | SIL Open Font License 1.1 |

> Verificar el texto de cada licencia en el paquete instalado (`node_modules/@fontsource/*/LICENSE`) antes de distribuir.

## Software

React, Vite, Zustand, @dnd-kit, Socket.IO, Express, zod, exceljs, qrcode, Vitest, ESLint y Prettier: licencia MIT. TypeScript: Apache-2.0.

## Contenido ISO

Los números y títulos de los controles son una paráfrasis; las evidencias son redacción propia. No se copia texto de ISO/IEC 27001:2022 ni 27002:2022. Todo el contenido está en `"validated": false` hasta que lo revise el ingeniero.
