# Mon IA 1.6.7 — Clan Peluche

Aplicación web React + TypeScript + Vite con backend Node/Firebase y un componente de escritorio Electron llamado **MonLocal**. Este repositorio parte del ZIP base `Mon-IA-1.6.1-integrada-con-mejoras-1.6.2` y conserva su estructura y funciones existentes.

> Esta entrega es una versión de trabajo ampliada. No se ha desplegado en Vercel ni se ha modificado Firebase de producción. Consulta `docs/INFORME-PRUEBAS.md` antes de instalarla.

## Arquitectura

- `src/`: interfaz React, chat, ajustes, administración, enciclopedia y Arduino Local.
- `src/lib/api.ts`: llamadas a backend y selección explícita de modo. El chat local llama a MonLocal directamente; no hace fallback a proveedores cloud.
- `src/hooks/useChats.ts`: historial Firebase para nube e historial `localStorage` separado para Local Computadora.
- `src/lib/localCanon.ts`: extracto offline de canon confirmado proporcionado por el creador. No sustituye toda la enciclopedia remota.
- `server/`: funciones/handlers y lógica de IA, conocimiento y canon inicial.
- `firestore.rules`: reglas de acceso. `config/monLocalCatalog` contiene solo metadatos de modelos locales y es legible por clientes; escritura solo administradores.
- `monlocal/`: aplicación Electron y puente HTTP loopback para Ollama y Arduino CLI.
- `android/`: decisión arquitectónica documentada para la futura aplicación nativa; no es todavía un proyecto Android compilable.

## Requisitos

- Node.js 22.x y npm.
- Firebase configurado para las funciones en nube, autenticación y Firestore.
- Para MonLocal: Windows x64, Ollama instalado por separado y un navegador en el mismo equipo.
- Para Arduino Local: MonLocal Desktop, Arduino CLI (MonLocal puede instalar la versión fijada), core de la placa y cable USB de datos para detectar/cargar físicamente.

## Desarrollo web

1. Copia `.env.example` a `.env.local` y configura únicamente variables necesarias. No pongas secretos de proveedores en variables `VITE_*`.
2. Ejecuta `npm ci`.
3. Ejecuta `npm run dev`.
4. Para comprobar producción: `npm run build`.
5. Pruebas de servidor: `npm run test:server`.
6. Pruebas de reglas (requieren Firebase CLI y emulador): `npm run test:rules`.

Las funciones de nube requieren configuración y despliegue de Firebase por separado. Esta entrega no las despliega.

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

**Verificación pendiente:** el build completo y Vitest requieren instalar dependencias (`npm ci`). No se debe considerar esta versión libre de errores hasta ejecutar `npm run build` y `npm run test:server` en el entorno de instalación.
