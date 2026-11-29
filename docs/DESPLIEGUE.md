# Despliegue en internet

El juego es **un único proceso Node** con estado en memoria y conexiones WebSocket (Socket.IO) abiertas
durante toda la partida. Eso fija lo que sirve y lo que no.

## Requisitos del anfitrión

| Requisito | Por qué |
|---|---|
| Proceso Node siempre encendido (≥ 22) | El estado de la sala vive en memoria |
| WebSockets entrantes sin límite de 120 s | Los jugadores permanecen conectados 20 min o más |
| **Una sola instancia** | No hay base de datos compartida: dos instancias serían dos salas distintas |
| HTTPS (el navegador usará `wss://`) | Los navegadores bloquean contenido mixto y los celulares desconfían de `http` |
| Disco persistente para `DATA_DIR` (opcional pero recomendable) | Respaldo y restauración tras una caída |

Para 30 jugadores basta 1 vCPU y 1 GB de RAM. Esa cifra es una estimación: las pruebas de carga con 25 bots
se hicieron en el equipo de desarrollo, no en un servidor remoto; repítelas contra el servidor real (ver abajo).

## Opciones

| Opción | ¿Sirve? | Comentario |
|---|---|---|
| **Hostinger, hosting compartido / Business / Cloud (Node.js)** | **No** | Según su documentación, las apps Node.js no aceptan WebSockets entrantes y las peticiones se cortan a los 120 s ([soporte de Hostinger](https://www.hostinger.com/support/?p=1364)). Confírmalo con su soporte, pero no cuentes con ello |
| **Hostinger VPS** | **Sí** | Control total del servidor: Docker, Caddy y puertos. Es la opción más cercana a lo que ya usas |
| Otro VPS (Hetzner, DigitalOcean, Contabo, OVH…) | Sí | Mismos pasos que el VPS de Hostinger |
| Microsoft Azure | Sí (App Service o VM) | Ver la sección «Microsoft Azure» más abajo |
| Plataformas de contenedores (Railway, Render, Fly.io…) | Sí, con cuidado | Usa el `Dockerfile`; fija **1 instancia**, desactiva el apagado por inactividad y monta un volumen en `/data`. Revisa precios y límites vigentes |
| Vercel, Netlify, Cloudflare Pages/Workers, Firebase Hosting | **No** | Son funciones sin estado: no mantienen la sala ni los WebSockets |

## Variables de entorno

| Variable | Uso |
|---|---|
| `PORT` | Puerto interno (3000 por defecto; muchas plataformas lo asignan) |
| `PUBLIC_URL` | Dirección pública, p. ej. `https://juego.midominio.com`. Es la que sale en el QR de `/proyeccion` y activa el modo público |
| `FACILITATOR_PIN` | Contraseña del facilitador. En modo público, mínimo 8 caracteres; si no la defines se genera una de 12 y se imprime en el log |
| `TRUST_PROXY` | `1` si hay proxy inverso delante (por defecto se activa con `PUBLIC_URL`; `0` lo desactiva). Sin esto, el bloqueo por IP vería siempre la IP del proxy |
| `DATA_DIR` | Carpeta de respaldos (`/data` en Docker) |
| `MAX_PLAYERS`, `MATCH_SECONDS`, `RESTORE_SESSION` | Como en local. La duración y las reglas se ajustan mejor desde la pestaña Configuración |

## Pasos en un VPS (Ubuntu/Debian) con Docker y Caddy

1. Apunta un dominio (registro A) a la IP del VPS.
2. Instala Docker (`curl -fsSL https://get.docker.com | sh`) y copia el proyecto (git o `scp`).
3. Crea `.env` junto a `docker-compose.yml`:
   ```
   PUBLIC_URL=https://juego.midominio.com
   FACILITATOR_PIN=una-contraseña-larga-y-propia
   ```
4. `docker compose up -d --build`. El contenedor solo escucha en `127.0.0.1:3000`.
5. Instala Caddy (`apt install caddy`) y pon en `/etc/caddy/Caddyfile`:
   ```
   juego.midominio.com {
       reverse_proxy 127.0.0.1:3000
   }
   ```
   `systemctl reload caddy`. Caddy obtiene el certificado HTTPS solo y deja pasar los WebSockets.
6. Abre solo los puertos 80 y 443 en el firewall del VPS (`ufw allow 80,443/tcp`).
7. Prueba: `https://juego.midominio.com/api/health` debe responder `{"ok":true,...}`.

Sin Docker: `npm ci && npm run build`, y ejecuta `node server/dist/index.js` con las variables anteriores bajo
`systemd` o `pm2` (con reinicio automático).

## Qué cambia al estar en internet

- **El PIN protege el panel.** Hay bloqueo por IP (5 fallos → 15 min) además del límite por conexión. Usa una
  contraseña larga y no la compartas con los jugadores. `/facilitador` y `/proyeccion` son accesibles para
  cualquiera que conozca la dirección; el PIN solo protege las acciones y el Excel.
- **Datos personales.** Los nombres reales de los estudiantes quedan en `DATA_DIR` (JSON y Excel). Descarga el
  Excel al terminar y ejecuta `npm run clean:sessions` en el servidor (o borra el volumen). Valora con la
  institución si necesita aviso de privacidad o autorización.
- **Una sesión a la vez.** Quien tenga el PIN puede reiniciar la sala; no hay varias salas.
- **Actualizar.** Reiniciar el contenedor corta la partida; hazlo fuera de una sesión. Si cae en pleno juego, la
  partida se restaura en pausa y los jugadores vuelven con su token (si `/data` es persistente).
- **Latencia.** Elige un VPS cerca de los jugadores (Ecuador: Estados Unidos o Brasil suelen dar menos
  latencia que Europa).

## Comprobación antes de la sesión

1. `curl https://juego.midominio.com/api/health`.
2. Entra desde 2 o 3 celulares con datos móviles (no con el wifi del servidor) y confirma que el QR de
   `/proyeccion` abre la dirección pública.
3. Prueba de carga contra el servidor real: `npm run bots -- --n 25 --url https://juego.midominio.com --pin <PIN>`.
4. Mira `docker compose logs -f` durante la prueba.

## Microsoft Azure

Azure sirve si se respetan las mismas reglas (una instancia, WebSockets, HTTPS). Los comandos de abajo
son una guía: **no se han ejecutado contra una suscripción real**; comprueba nombres y opciones con
`az <comando> --help` y los precios en la calculadora de Azure.

| Servicio | ¿Sirve? | Comentario |
|---|---|---|
| **App Service (Linux, contenedor)** | **Sí, la opción recomendada** | HTTPS y dominio propio con certificado gratuito gestionado, sin mantener un servidor. Necesita un plan **Basic (B1) o superior**: el plan gratuito no tiene «Always On» y limita los WebSockets |
| Máquina virtual (serie B) | Sí | Igual que un VPS: sigue los pasos de Docker y Caddy de arriba |
| Container Apps | Sí | Fija mínimo y máximo de réplicas en 1 (sin escalar a cero) y habilita ingreso HTTP. Más piezas que App Service |
| Azure Web PubSub | No tal cual | Es un servicio WebSocket propio; exigiría reescribir la capa de Socket.IO |
| Functions, Static Web Apps | **No** | Sin estado: no mantienen la sala |

Si la institución ofrece Azure for Students o créditos educativos, revísalo antes de pagar. Para la
región, elige la más cercana a los jugadores con la que cuentes (East US o South Central US,
o Brazil South) y mide la latencia.

### App Service con contenedor

```bash
az group create -n rg-auditas -l eastus
az acr create -g rg-auditas -n <acrunico> --sku Basic --admin-enabled true
az acr build -r <acrunico> -t auditas:1 .          # usa el Dockerfile del proyecto
az appservice plan create -g rg-auditas -n plan-auditas --is-linux --sku B1 --number-of-workers 1
az webapp create -g rg-auditas -p plan-auditas -n <appunica> \
  --container-image-name <acrunico>.azurecr.io/auditas:1 \
  --container-registry-url https://<acrunico>.azurecr.io
az webapp config set -g rg-auditas -n <appunica> --web-sockets-enabled true --always-on true
az webapp config appsettings set -g rg-auditas -n <appunica> --settings \
  WEBSITES_PORT=3000 WEBSITES_ENABLE_APP_SERVICE_STORAGE=true DATA_DIR=/home/data \
  PUBLIC_URL=https://<appunica>.azurewebsites.net FACILITATOR_PIN=<contraseña-larga> TRUST_PROXY=1
```

- Si pide credenciales del registro, usa las de `az acr credential show` o una identidad administrada.
- **Una sola instancia:** mantén `number-of-workers 1` y no actives el escalado automático.
- **Dominio propio:** en el portal, «Custom domains» y un certificado gestionado; luego cambia `PUBLIC_URL`.
- `/home` es el almacenamiento persistente de App Service: ahí quedan los respaldos (`DATA_DIR=/home/data`).
  Si el contenedor no pudiera escribir ahí, el juego sigue funcionando pero sin respaldo ni restauración;
  se vería en el registro («No se pudo guardar el respaldo»).
- Registro en vivo: `az webapp log tail -g rg-auditas -n <appunica>` (ahí aparece el PIN si no lo fijaste).
- Azure añade el puerto en `X-Forwarded-For` (`IP:puerto`); el servidor ya lo quita para que el bloqueo
  de PIN por IP funcione.
- **Costos:** el plan B1 se cobra mientras exista, aunque no haya partida. Detenerlo o borrar el grupo de
  recursos (`az group delete -n rg-auditas`) entre sesiones evita pagar por tiempo ocioso.

## Resultados de la primera prueba en Render (plan gratuito)

Servicio `https://auditas-of-court.onrender.com`, 25 bots lanzados desde el equipo de desarrollo (Ecuador) con
`npm run bots -- --n 25 --fast --url … --pin …` y una partida de 3 minutos (configurada desde el panel):

| Medida | Resultado | Meta |
|---|---|---|
| Jugadores con informe final | 25 de 25 | 100 % |
| Desconexiones | 0 | 0 |
| Tareas completadas | 305 (12,2 por jugador) | — |
| Apertura de tarea (p95) | 281 ms | < 500 ms |
| Difusión de cobertura (p95) | 164 ms | < 1 s |
| Excel | Correcto, 4 hojas, 25 jugadores | — |

**Inactividad:** tras 20 minutos sin ninguna petición el servicio se había apagado (el primer acceso mostró 9 s de
uptime, es decir, un arranque nuevo) y tardó **14 s** en responder; el segundo acceso, 0,6 s. Al apagarse se pierde
el estado en memoria, así que abre la página antes de la sesión.

Pendiente de medir: partida completa de 20 minutos y la prueba con celulares reales por datos móviles. Las latencias incluyen el viaje por internet
desde Ecuador hasta la región del servicio.
