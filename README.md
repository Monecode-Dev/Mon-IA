# Mon IA 1.9.11 — Clan Peluche

**Candidata 1.9.11:** Mon Agent integrado al chat normal mediante tres modos compactos; memoria manual por proyecto y contexto de proyecto aislado por cuenta. Consulta `docs/MON-AGENT-INTEGRADO-1.9.9.md` y `docs/PREPRODUCCION-200-USUARIOS-1.9.9.md`. Incluye endurecimiento de Mon Chrome 1.0.2: el puente solo se registra en el origen vinculado y las URL de pestañas ocultan parámetros sensibles. Sigue siendo candidata: no está certificada para producción hasta completar build, reglas, E2E y pruebas de carga.


**Corrección Mon Pulse 1.9.11:** búsqueda migrada a Gemini 3.8 Flash con respaldo Gemini 3.5 Flash-Lite, reembolso de cuota ante fallos del proveedor y mensajes claros cuando falta `GEMINI_API_KEY`. La clave debe configurarse en Proveedores IA o en secretos del servidor; no va en `.env.production`.

Aplicación web React + TypeScript + Vite con backend Node/Firebase y un componente de escritorio Electron llamado **MonLocal**. Esta versión de trabajo se construye sobre el candidato 1.9.7 revisado y se contrasta con tu ZIP original 1.9.5 para conservar la configuración y las funciones existentes.

> Esta entrega es una versión de trabajo ampliada. No se ha desplegado en Vercel ni se ha modificado Firebase de producción. Consulta `docs/INFORME-PRUEBAS.md` antes de instalarla.

## Arquitectura

- `src/`: interfaz React, chat, ajustes, administración, enciclopedia y Arduino Local.
- `src/lib/api.ts`: llamadas a backend y selección explícita de modo. El chat local llama a MonLocal directamente; no hace fallback a proveedores cloud.
- `src/hooks/useChats.ts`: historial Firebase para nube e historial `localStorage` separado para Local Computadora.
- `src/lib/localCanon.ts`: extracto offline de canon confirmado proporcionado por el creador. No sustituye toda la enciclopedia remota.
- `server/`: funciones/handlers y lógica de IA, conocimiento y canon inicial.
- `firestore.rules`: reglas de acceso. `config/monLocalCatalog` contiene solo metadatos de modelos locales y es legible por clientes; escritura solo administradores.
- `monlocal/`: aplicación Electron y puente HTTP loopback para Ollama, Arduino CLI, Mon Dive y Terminal local (PowerShell/bash/zsh con autorización nativa).
- `monchrome/`: extensión Chrome Manifest V3 para Mon Dive (fase 4); instala y configura siguiendo `docs/MON-CHROME.md`.
- `android-mon/`: app de Android que hace de asistente del teléfono («Hey Mon», voces, control del teléfono y tele Samsung). Guía: `docs/MON-ASISTENTE.md`.
- `android/`: decisión arquitectónica documentada para la futura aplicación nativa; no es todavía un proyecto Android compilable.

## Requisitos

- Node.js 22.x y npm.
- Firebase configurado para las funciones en nube, autenticación y Firestore.
- Para MonLocal: Windows x64, Ollama instalado por separado y un navegador en el mismo equipo.
- Para Arduino Local: MonLocal Desktop, Arduino CLI (MonLocal puede instalar la versión fijada), core de la placa y cable USB de datos para detectar/cargar físicamente.

## Desarrollo web

1. Para producción se conserva `.env.production`, que contiene únicamente la configuración pública web `VITE_FIREBASE_*` de Firebase y debe viajar con el repositorio para que Vite la lea al compilar. `.gitignore` permite ese archivo. No contiene claves de Gemini ni credenciales de administrador. Para desarrollo puedes copiar `.env.example` a `.env.local`. Nunca pongas secretos de proveedores en variables `VITE_*`. Las credenciales privadas del backend se configuran por separado en el entorno seguro del servidor.
2. Ejecuta `npm ci`.
3. Ejecuta `npm run dev`.
4. Para comprobar producción: `npm run build`.
5. Pruebas de servidor: `npm run test:server`.
6. Pruebas de reglas (requieren Firebase CLI y emulador): `npm run test:rules`.

Las funciones de nube requieren configuración y despliegue de Firebase por separado. Esta entrega no las despliega.

## Mon Terminal (acceso local al equipo)

Desde el botón Terminal de la barra superior o el menú lateral, todos los apartados de Mon IA pueden abrir el mismo espacio de terminal del equipo. MonLocal debe estar instalado y abierto. Selecciona una carpeta, escribe un comando y revisa el aviso nativo de autorización antes de ejecutarlo. Permite hasta 2 procesos activos, salida limitada, máximo 10 minutos por proceso y limpieza de trabajos terminados. El directorio elegido es el punto de inicio, no una caja de arena: los comandos usan los permisos de tu cuenta y pueden acceder a otros archivos. La integración actual ejecuta comandos y conserva procesos; todavía no ofrece una TTY completa ni ejecución autónoma sin aprobación. Consulta `docs/MON-LOCAL-TERMINAL.md` y `docs/INSTALAR-MONLOCAL-0.5.0.md` para actualizar el componente de escritorio.

## Mon Chrome (extensión para Chrome)

Consulta `docs/MON-CHROME.md` para la instalación de pruebas y `docs/DISTRIBUCION-MON-CHROME-MULTIUSUARIO.md` para el plan de distribución multiusuario por Chrome Web Store. La extensión aún no está publicada en la tienda; la instalación manual sirve solo para pruebas internas. Consulta también los permisos y avisos de privacidad antes de abrir una beta amplia.  Carga la carpeta `monchrome/` desde `chrome://extensions` con el modo de desarrollador, configura el origen exacto de Mon IA y selecciona una pestaña desde el botón del globo en el modo voz. La extensión controla solo la pestaña elegida, con aprobación por acción y parada de emergencia `Ctrl+Shift+Y`. El modo autónomo aplica una segunda comprobación al texto real del elemento: si detecta un botón sensible, bloquea el clic y pide que la persona lo revise directamente.

## MonLocal Windows

Consulta `docs/MONLOCAL-WINDOWS.md`. Resumen:

1. En Windows x64, abre `monlocal/` y ejecuta `npm install`.
2. Para desarrollo: `npm start`.
3. Para generar el instalador NSIS: `npm run dist:win`.
4. Instala Ollama desde su sitio oficial; es software de terceros y no viene incluido en el instalador MonLocal.
5. Abre MonLocal y autoriza el origen HTTPS exacto de la aplicación web.
6. En Mon IA, Configuración → Local Computadora, descarga un modelo real, verifica el alias publicado por el administrador y selecciónalo.

El instalador Windows no se incluye en este ZIP porque este entorno no dispone de Windows/Electron Builder instalado para producirlo y probarlo.

## Arduino Local

Consulta `docs/ARDUINO-LOCAL.md`. La versión incluida tiene editor CodeMirror con resaltado C/C++ básico, proyectos `.ino` individuales, ejemplos, compilación, carga con confirmación y monitor serial mediante Arduino CLI. No se ha hecho una prueba física: falta el cable USB de datos y una placa conectada.

## Modos de IA

- **Nube:** proveedores y claves configurados en el backend existente.
- **Local Computadora:** chat de texto con Ollama a través de MonLocal. El historial se guarda solo en el `localStorage` del navegador y no se sincroniza con Firestore. Imágenes no están habilitadas en este modo.
- **Local Teléfono:** reservado para la futura app Android nativa. No ejecuta inferencia en esta versión.
- **Arduino Local:** laboratorio de programación; el asistente usa el modo Nube o Local Computadora seleccionado explícitamente. No cambia de modo por sí solo.

## Licencias de terceros

Consulta `docs/LICENCIAS-TERCEROS.md`. Los nombres comerciales Mon-* pertenecen a la interfaz de Mon IA y no afirman que existan modelos reales con esos nombres. Cada alias debe mapearse a un identificador real y licencia verificada.


## Mejoras multimodales y modos de trabajo

- El chat representa imágenes Markdown seguras y encuestas locales con bloques `mon-poll` (no son votaciones globales).
- Las imágenes de las fichas de la enciclopedia se adjuntan a la respuesta cuando la consulta trata sobre su apariencia; se muestran dentro del chat.
- Mon Pics permite seleccionar `Mon-2.4-Picture` (generación Flux Schnell) o `Mon-2.4-Picture-Edit` (transformación de foto con Stable Diffusion img2img). El segundo requiere una foto. El administrador define el modelo predeterminado y una guía de estilo desde Configuración.
- Mon Code permite elegir Automático, Crear, Corregir, Explicar u Optimizar; el administrador puede añadir instrucciones de trabajo desde Configuración.
- Las funciones de encuesta guardan la selección local en la interfaz; no publican conteos compartidos ni resultados agregados.


## Interacciones especiales configurables (1.6.4)

En Panel de administración → Configuración → Interacciones especiales del chat puedes crear hasta 20 reglas. Cada regla se activa por frase contenida, inicio de mensaje o pregunta sobre una frase. La tarjeta puede mostrar una nota, una imagen arriba o al lado, reproductor de audio, video y hasta cuatro botones que envían una instrucción a Mon IA. Puedes pegar URLs HTTPS o adjuntar archivos desde el panel; los adjuntos se guardan en Firebase Storage bajo `public-interactions/`.

Para adjuntar archivos, conserva/configura `VITE_FIREBASE_STORAGE_BUCKET` en tu `.env.local` y despliega también `storage.rules` (`firebase deploy --only storage`). El bucket debe estar habilitado en Firebase Storage y la cuenta administradora debe tener el custom claim `admin: true`, igual que las reglas de Firestore. Las tarjetas aparecen debajo del mensaje que coincide con la regla; las reglas se aplican en vivo sin nuevo despliegue.

Mon IA también puede incluir imágenes Markdown (`![descripción](https://...)`), tarjetas visuales `mon-card` (post-it, hoja o tarjeta con medios y botones) y bloques de encuesta `mon-poll`. No se permite HTML/JavaScript arbitrario en el contenido del modelo.


## 1.6.5 — Biblioteca visual para el chat

- Mon IA puede mostrar imágenes relacionadas recuperadas de la enciclopedia y renderizar imágenes Markdown en las respuestas.
- El panel de administrador incluye una biblioteca reutilizable de hasta 40 imágenes: permite subir imágenes propias, importar imágenes de la enciclopedia a Firebase Storage y seleccionarlas en interacciones especiales. La IA también recibe los nombres y URLs aprobados de esa biblioteca para ilustrar sus respuestas cuando sean pertinentes.
- Las reglas de interacción pueden mostrar tarjetas, post-its u hojas, imágenes arriba o al lado, audio, video y botones. También se puede pegar una URL HTTPS directa de una imagen encontrada en Chrome; debe ser un enlace al archivo de imagen, no a la página de resultados.
- Las encuestas `mon-poll` permiten seleccionar una o varias opciones y enviar la elección a Mon IA. Las selecciones son individuales; no son votaciones globales.
- Para que los archivos multimedia funcionen en producción, configura Firebase Storage y despliega `storage.rules`.

## Mon Pics integrado al chat (1.6.6)

- En el chat, el botón de varita genera una imagen con el texto escrito, usando el mismo servicio y cuota de Mon Pics.
- Mon IA puede preparar una solicitud `mon-image`; la persona confirma con el botón **Crear imagen con Mon Pics**.
- La imagen generada se guarda en la galería Mon Pics y aparece también en el historial del chat. El apartado Mon Pics continúa siendo el estudio independiente con galería y editor.
- Las interacciones especiales permiten configurar por separado Fade In y Fade Out de audio y del sonido de vídeo (0–30 000 ms). La transición se aplica al volumen al reproducir y durante el tramo final del medio.

La generación dentro del chat requiere iniciar sesión. La creación se ejecuta en la función segura `generatePicture`, que escribe el mensaje de imagen con Firebase Admin; no se abren permisos de escritura del historial al navegador.


## 1.6.7 — Enciclopedia de combate y recuperación de canon

- La enciclopedia se amplía con la escala completa de 15 rangos, capacidad destructiva de cada grado, subniveles, estadísticas de evaluación, requisitos de Calamidad y perfiles de Mone/Zorry.
- Se documentan Expansión de Dominio, tipos ofensivo (+120%) y táctico (+180%), choque de dominios, Dominio Simple, Velos, Técnicas V y TKI.
- Se añade Black Flash con su sincronización de 0.000000001 s, progresión de cadena 10, 10², 10³… y aumento de estadísticas descrito por el creador.
- Se amplían las reglas de maldiciones, monstruos, transferencia de poderes, combate, torneos, maestros y requisitos de liderazgo. Las ambigüedades se marcan expresamente como pendientes.
- La recuperación temática expande consultas generales sobre rangos, dominios, Black Flash, Kunan, TKI, maldiciones y monstruos; eleva los resultados relevantes y el contexto de conocimiento disponible.
- Se inyecta una referencia esencial del sistema de combate en el prompt de todos los modelos Mon para que los conceptos fundamentales no dependan de una búsqueda exacta.
- Importación recomendada: `docs/enciclopedia-clan-peluche-1.6.7-delta.json` desde Panel → Enciclopedia, modo **overwrite**. El delta contiene únicamente entradas nuevas o corregidas; no reemplaza personajes o datos ajenos a esta actualización. La versión completa se incluye como respaldo.

**Verificación de esta entrega:** en el entorno de preparación, `npm ci` no pudo resolver `registry.npmjs.org` (`EAI_AGAIN`), por lo que aquí no se completaron `npm run build` ni Vitest. La workflow de GitHub Actions ejecutará esas comprobaciones en un runner limpio; no despliegues a producción hasta que finalicen correctamente. Consulta `docs/BUILD-STATUS-1.9.11.md`.


## Verificación de GitHub Actions

Al subir cambios, `.github/workflows/verify.yml` ejecuta la instalación limpia, compilación, pruebas del servidor, terminal, extensión y pruebas con emuladores Firebase. Espera a que ambos trabajos terminen correctamente antes de desplegar. Consulta `docs/BUILD-STATUS-1.9.11.md` para conocer las comprobaciones realizadas en el entorno de preparación.
