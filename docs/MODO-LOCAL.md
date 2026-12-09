# Modo local de Mon IA: computadora (Ollama) y teléfono

Mon IA tiene tres formas de responder (Configuración → **Modos de IA**):

| Modo | Dónde piensa la IA | Necesita Internet | Instalar algo |
|---|---|---|---|
| Nube | Proveedores gratuitos (Groq, Gemini…) | Sí | No |
| Local Computadora | Ollama en tu PC con Windows, a través de MonLocal | Solo para descargar modelos | Ollama + MonLocal |
| Local Teléfono | Dentro del navegador del teléfono | Solo para descargar el modelo (una vez) | Nada |

En los dos modos locales las conversaciones se guardan solo en ese aparato y nunca se envían a la nube.

## Local Teléfono (sin instalar nada)

1. En el teléfono abre Mon IA en **Chrome** (Android) o Safari (iPhone), sin modo incógnito.
2. Ve a **Configuración → Modos de IA → Local Teléfono**.
3. Con Wi-Fi, pulsa **Descargar** en *Qwen2.5 0.5B (recomendado)* (491 MB). Si se corta, vuelve a pulsar: continúa donde se quedó.
4. Cuando diga «En uso», pulsa **Probar el modelo**.
5. Vuelve al chat y escribe. Funciona en modo avión.

Ajustes: «Memoria de la conversación» (más = recuerda más mensajes pero usa más RAM), «Largo de las respuestas» y «Creatividad» («Precisa» inventa menos).

Límites honestos:
- Es un modelo pequeño: puede equivocarse o inventar detalles. Solo conoce un resumen del canon de Clan Peluche (elige los puntos que tienen que ver con la pregunta). Para datos exactos, modo Nube.
- No ve imágenes ni crea fotos.
- La primera respuesta tarda más (carga el modelo). Probado en Chromium con perfil de Pixel 7 en un servidor: 4,5 s para una frase corta y 30–90 s para una respuesta con datos del canon. **No se ha probado en un teléfono físico**: la velocidad real depende del teléfono.
- Usa un solo núcleo del procesador (el multihilo exige cabeceras COOP/COEP que romperían el inicio de sesión con Google).

## Local Computadora (Ollama + MonLocal, Windows)

### Lo instala cada persona en su PC
1. Instala **Ollama** desde https://ollama.com/download/windows y ábrelo una vez.
2. Instala **Node.js 22** (https://nodejs.org).
3. Descarga el código de Mon IA (GitHub → Code → Download ZIP) y en PowerShell:
   ```powershell
   cd Mon-IA\monlocal
   npm install
   npm start
   ```
   (Para crear un instalador `.exe`: `npm run dist:win`; queda en `monlocal\dist\`.)
4. En la ventana de **MonLocal**: escribe `https://mon-ia-system.vercel.app` en «Conectar tu aplicación web» y pulsa **Autorizar este dominio**. Pulsa «Comprobar conexión»: debe decir «Ollama conectado».
5. En Mon IA (en esa misma PC): **Configuración → Modos de IA → Local Computadora**. Si Chrome pregunta si la página puede acceder a dispositivos de tu red local, pulsa **Permitir**.
6. Ahí mismo elige un modelo y pulsa **Descargar modelo elegido**; cuando termine, selecciónalo y chatea.

### Lo configura el administrador (una vez, para todos)
Panel → pestaña **MonLocal**:
1. Activa **Habilitar MonLocal**.
2. Para cada alias Mon (por ejemplo Mon-5.5) escribe el **identificador exacto de Ollama** (como aparece en https://ollama.com/library, por ejemplo `qwen2.5:3b`), pega la ficha oficial y marca la confirmación.
3. Rellena RAM y almacenamiento mínimos (o 0 si no lo sabes), modalidades «texto» y guarda.
Solo los alias habilitados y con el modelo instalado aparecen para elegir.

### Problemas típicos
- «No se detectó MonLocal»: la ventana de MonLocal no está abierta, o el dominio no está autorizado (paso 4).
- «Origen no autorizado»: autorizaste otro dominio; escribe exactamente `https://mon-ia-system.vercel.app`.
- MonLocal abierto pero «Ollama no está iniciado»: abre Ollama o pulsa «Iniciar motor».
