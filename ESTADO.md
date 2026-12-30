# Estado del proyecto Mon IA (v1.9.11 — candidata con endurecimiento de Mon Chrome)

## Mon IA como asistente del teléfono (29 dic 2026)
- 🧪 **App para Android** (`android-mon/`): sale en «App de asistente digital», despierta con «Hey Mon» o «Mon IA» en segundo plano, hace órdenes directas y tareas de varios pasos con permiso, y controla teles Samsung por wifi. Probada en un Android 13 virtual y con una tele simulada; falta probarla en un teléfono y una tele reales. Guía: `docs/MON-ASISTENTE.md`.
- 🧪 **Versión 1.2**: entiende mejor, varias órdenes en una frase, poner series y películas paso a paso, automatizaciones, notas, listas, clima, notificaciones, modo gaming, modo seguridad y hologramas (modelos, mapas, rutas y fotos). Lo nuevo se probó en un Android virtual salvo los hologramas, que se probaron con el mismo código gráfico en un navegador y con pruebas automáticas; falta el teléfono real.
- 🧪 **Versión 1.1**: comandos rápidos, guía dentro de la app, Jarvis, modo activo y pasivo, memoria e historial, calculadora exacta, permisos con botones Sí y No, apagar el teléfono, infrarrojo de respaldo para la tele, oído más fino, respuestas más rápidas y aspecto nuevo.
- 🧪 **«Hey Mon»**: con 5 voces sintéticas oyó 33 de 40 llamadas y se despertó por error 1 vez en 500 frases.
- ✅ **Voces de Cody, Phony, Tabsy, Calc y Arduy** en el modo voz, original o humana (63 MB, una vez).
- ✅ **Dictado en silencio**: ya no aparecen palabras inventadas («Clan Pez, Kunan»). El silencio no se envía y el servidor descarta el eco de los nombres.

## Mi cuenta, más mensajes y Ya Quedó (27 dic 2026)
- ✅ **Mi cuenta** en el panel: banco, tipo, nombre y número para recibir transferencias (`config/payAccount`). Solo la ve quien tiene una solicitud de plan pendiente, con un código y un campo para la boleta. El plan se sigue activando a mano en Pagos.
- ✅ **Más mensajes**: Gratis 150 al día y 1000 por semana, Pro 900 y 5500, Coding 1500 y 9000; Max sigue sin tope. Si en el panel ya hay límites guardados, mandan esos.
- ✅ **Ya Quedó** (`yaquedo-app.vercel.app`) tiene cupo propio en «IA en tu página web»: 400 al día por cuenta y 2000 en total. Pregunta desde su servidor, así que admite 240 peticiones por minuto.

## Mon Local en un toque, enlaces de video y logos (22 dic 2026)
- ✅ **Mon Local** en el selector de modelos: un botón instala y activa el modo sin Internet (usa MonLocal, Ollama o LM Studio si están; si no, un modelo dentro del navegador). Vuelve a la nube eligiendo un modelo de la nube. Mientras responde, tu mensaje ya se ve.
- ✅ **Centro de instalación** (en Mon Local y en «Mon en tu escritorio»): app, modelos del navegador, MonLocal, Ollama, Mon Dive para Android y Arduino. MonLocal 0.7.0 instala Ollama con winget y un permiso en ventana nativa (`/engine/install`).
- ✅ **Enlaces de video**: YouTube y archivos .mp4/.webm/.mov se analizan; TikTok, Instagram, Facebook, X, Vimeo, Dailymotion y Twitch por su ficha pública y portada, y lo dice (`server/videoLinks.ts`). Antes fallaba porque los modelos de respaldo (Gemini 2.x) ya no existen. Si los modelos de chat se quedan sin cupo, se entrega la respuesta que escribió el modelo que sí vio el video.
- ✅ **Comparaciones con otras IA** sin ponerse siempre al final ni inventar puntajes; Mon Open Lab también acepta Otros Modelos.
- ✅ Un «hola» a mitad de una charla la continúa (antes saludaba como chat nuevo). Logos por modelo. GLM 5.3 retirado porque no respondía.
- ✅ Probado: pruebas del servidor y de MonLocal, y en Chromium la instalación real del modelo, el chat local y la vuelta a la nube.
- ⚠️ Sin probar: el análisis de un video real en producción, la instalación de Ollama en un Windows real y teléfonos reales. Sin tarjeta gráfica, el modelo del navegador puede tardar más de un minuto en la primera respuesta.

## Mon Navegador y modos locales con respaldos (dic 2026)
- ✅ **Mon Navegador**: Mon IA y Mon Code tienen su propio navegador (Chromium sin ventana en `api/browse.ts`, gratis dentro de Vercel). Abre páginas, busca, hace clic, escribe en buscadores y muestra en vivo la dirección, la captura y los pasos en una ventana flotante. Se activa con «Herramientas → Usar el navegador» (el próximo mensaje navega antes de responder y cita las páginas), con `/navegador` o con la brújula de Mon Code.
- ✅ Seguridad: solo direcciones públicas (bloquea redes internas también por DNS y en cada petición de la página), nunca inicia sesión, compra, publica ni escribe contraseñas o tarjetas; lo que dicen las páginas se trata como datos. Cupo diario por plan (Gratis 5, Pro 30, Coding 60, Max 120; ajustable en `config/browser` con `enabled` y `perDay`) y gasta 1 mensaje.
- ✅ Probado: arranque de Chromium en una vista previa de Vercel (3,3 s con example.com), Chromium local (clic, escribir, bloqueo de contraseña, captura) y 30 pruebas en `tests/browser.test.ts`.
- ✅ **Local Computadora con respaldos**: MonLocal → Ollama directo (cualquier sistema, con `OLLAMA_ORIGINS`) → LM Studio → modelo dentro del navegador (sin instalar nada). Si uno no responde, pasa al siguiente solo. «Configurar todo» ya no se detiene si falta MonLocal.
- ✅ **Local Teléfono**: si falta memoria, reintenta sin aceleración gráfica, con menos memoria de conversación y con el modelo más ligero descargado.
- ✅ **Respaldo en la nube** (apagado por defecto): si nada local puede responder, contesta un modelo Mon en la nube.
- ⚠️ Sin probar todavía: el recorrido completo con un modelo real eligiendo los pasos (las vistas previas no tienen las credenciales de Firebase), teléfonos reales, Ollama y LM Studio reales.

## Cambios v1.9.11 — Mon Pulse y búsqueda de actualidad
- ✅ Migración automática de Gemini 2.0/2.5 a `gemini-3.8-flash`, con respaldo `gemini-3.5-flash-lite` para Google Search grounding.
- ✅ Se devuelve la cuota global cuando Google no acepta la solicitud.
- ✅ Diagnóstico claro de clave ausente, permisos, límites de proveedor, cuotas y resultados vacíos; Mon Pulse puede reintentar errores recuperables.
- ✅ Pruebas nuevas de selección de modelo, fallback, redacción de claves y fuentes.
- ⚠️ Para que Pulse funcione en producción sigue siendo necesaria una `GEMINI_API_KEY` válida en Proveedores IA o secretos del servidor.

## Base v1.9.9 — Mon Agent en el chat

## Cambios v1.9.11 — endurecimiento de Mon Chrome
- ✅ Selector compacto dentro del chat: Solo aplicación, Aplicación + herramientas y Automático.
- ✅ El modo se envía al servidor; el modo `auto` reutiliza Smart Router de Monlearns.
- ✅ Memoria manual por proyecto, aislada por usuario, con 40 recuerdos máximos y 280 caracteres por recuerdo.
- ✅ El chat consulta solo el nombre del proyecto y la memoria; evita cargar todo el mapa `files` en cada mensaje.
- ✅ Se conserva el historial de Mon Code (hasta 20 snapshots) y se reutilizan Monlearns, Espacios y Mon Co-op.
- ✅ Se refuerzan las pruebas de seguridad de comandos de MonLocal.
- ⚠️ No es aún un runtime universal de herramientas: el chat no puede ejecutar directamente cualquier acción de Mon Code, MonLocal, Mon Chrome o Mon Flow.
- ⚠️ La compilación integral, emuladores Firebase, dispositivos móviles y pruebas de carga de 200 usuarios siguen pendientes.
- ⚠️ Mon Chrome aún no está publicado en Chrome Web Store; `android/README.md` describe una PWA, no una app nativa.



## Cambios v1.9.8 — Mon Terminal y configuración Firebase preservada
- ✅ Recuperado `.env.production` del proyecto original 1.9.5. Contiene únicamente `VITE_FIREBASE_*` públicas del cliente Firebase; `.gitignore` ahora lo incluye expresamente. No se trasladaron esas seis variables a Vercel.
- ✅ Nuevo apartado Terminal local, accesible desde la barra superior y el menú lateral en todas las secciones. Comparte el mismo espacio de trabajo local.
- ✅ MonLocal 0.5 ejecuta procesos mediante PowerShell (Windows), zsh (macOS) o bash (Linux), con confirmación en ventana nativa por comando.
- ✅ Límites: 2 procesos activos, 10 minutos por proceso, 180 000 caracteres por salida, máximo 20 trabajos recientes y caducidad de 5 minutos para trabajos finalizados.
- ✅ Bloqueo básico de comandos de apagado/formateo y borrados masivos de raíz; botón para detener procesos.
- ✅ Pruebas Node integradas para validación de comandos, operaciones bloqueadas, recorte de salida e identificadores de trabajos.
- 🟡 Build completo, prueba real en Windows, instalador NSIS, TTY completa, bucle autónomo del agente, emuladores Firebase y carga de 200 usuarios siguen pendientes.


## Cambios v1.9.7 — Auditoría previa al lanzamiento
- ↩️ La decisión de retirar `.env.production` se revirtió en 1.9.8 tras contrastar con el ZIP original 1.9.5: ese archivo contiene solo configuración pública `VITE_FIREBASE_*` y se conserva en 1.9.8.
- ✅ Mon Chrome comprueba el texto real del elemento antes de hacer clic en modo autónomo y bloquea acciones sensibles sin aprobación humana.
- ✅ Cachés dinámicas de cuentas administradoras y sitios públicos limitadas por caducidad y tamaño.
- ✅ Mon Memoria ya no borra recuerdos manuales cuando está llena; se añadieron pruebas unitarias específicas.
- 🟡 Build completo, pruebas Vitest, emuladores Firebase, Chrome real y carga de 200 usuarios siguen pendientes por falta de instalación completa de dependencias y entorno de ensayo.

## Cambios v1.9.6 — Mon Chrome (fase 4)
- ✅ Nueva extensión Chrome Manifest V3 en `monchrome/`: puente seguro con origen exacto de Mon IA, lista de pestañas de la misma ventana, lectura de página/captura, clic, escritura en campos normales, teclas seguras y scroll.
- ✅ Integración en el modo voz: botón Mon Chrome, selector de pestaña, permiso expreso para iniciar, aprobación por acción y modo autónomo opcional con confirmaciones, pausas y límite de 30 pasos.
- ✅ Sesión de hasta 10 minutos; parada desde la app, botón de la extensión o `Ctrl+Shift+Y`. Bloqueos para campos de contraseña/pago y selectores de archivos.
- ✅ Pruebas nuevas para las marcas, validación de coordenadas y acciones sensibles.
- 🟡 Falta probar la extensión en Chrome real, con el dominio de Vercel de la persona y con páginas de distintos sitios. No se declara todavía una prueba de navegador real.
- ⏳ Fase 5 (Android): el servicio de accesibilidad y el control limitado del teléfono siguen sin implementarse en este ZIP.


## Cambios v1.9.5 — Mon Dive Fase 3 (modo autónomo)
- ✅ Casilla «Modo autónomo» en el control: encadena pasos solo; pide permiso si Mon marca [[confirmar]], si `riskOf` (en `divePointer.ts`) detecta algo delicado, si repite lo mismo o cada 8 pasos. Tope 30 pasos; avisa a Mon si la pantalla no cambió.
- ✅ Pruebas nuevas de `parseConfirm`/`riskOf`. ⚠️ Sin probar con el modelo en vivo ni en Windows real.
- ⏳ Fase 4 (Mon Chrome), Fase 5 (teléfono).

## Cambios v1.9.4 — Mon Dive Fase 2 (control del ratón y teclado)
- ✅ MonLocal 0.4: `monlocal/control.cjs` + rutas `/control/status|start|screenshot|act|overlay|stop`. Permiso en diálogo nativo, 10 min, atajo Ctrl+Alt+Esc obligatorio, barra roja y marcas sobre la pantalla real, combinaciones peligrosas bloqueadas.
- ✅ Web: botón del cursor en el modo voz, tarjeta Aprobar/Omitir por acción, captura nueva tras cada paso (`src/lib/monControl.ts`, `divePointer.ts`). Instrucciones de Mon en `server/handlers.ts` (prefijo 🖱️).
- ✅ Pruebas: validación de teclas/acciones, acciones del chat y smoke test del puente (control apagado por defecto). ⚠️ NO probado en un Windows real (clic, escribir, teclas, overlay, Ctrl+Alt+Esc).
- ⏳ Fase 3 (modo autónomo con confirmaciones), Fase 4 (Mon Chrome), Fase 5 (teléfono).

## Cambios v1.9.2 — Fase 1
- ✅ Panel «Uso y contexto»: la tarjeta de contexto muestra solo mensajes, tokens y barra (sin texto explicativo); el pie ya no menciona «proveedor».
- ✅ Errores que ve el público (búsqueda, transcripción de voz) ya no nombran Gemini, Groq ni Whisper. El panel de administración conserva los nombres porque ahí se configuran las claves.
- ✅ Mon Dive Fase 1: vista previa de lo que Mon ve con indicador «viendo», botón Parar y marcas [[señalar x=.. y=.. | texto]] que señalan puntos (no se leen ni se ven en el chat). Instrucción de Dive en `server/handlers.ts`.
- ✅ `tsc` (cliente y servidor) sin errores. ⏳ Fases 2 a 4 (ratón con MonLocal, Mon Chrome) pendientes.

## Novedades v1.9.1 — Mon Dive, voz más rápida y «Configurar todo»
- ✅ **Mon Dive** (modo voz → botón de pantalla): Mon IA ve tu pantalla y te guía con voz. Solo computadora con Chrome/Edge; sin instalar nada. En celular avisa por qué no. Detalles y límites: `docs/MON-DIVE.md`. Todavía NO mueve el ratón (haría falta MonLocal con permisos de control).
- ✅ **Dictado más rápido** (`startDictation(..., { fast: true })`): texto en vivo del navegador + Whisper; gana el que llegue primero (espera máx. 1,2 s).
- ✅ **Voz del chat**: silencio de 0,9 s, primera frase desde la coma, primer bloque de nube corto y siguiente audio precargado.
- ✅ **Configurar todo por mí** en Local Computadora y Local Teléfono (`src/components/AutoSetup.tsx`, `src/lib/autoSetup.ts`): elige modelo gratis Apache-2.0 según RAM/disco, descarga, deja elegido y guía de instalación de MonLocal/Ollama.
- ✅ Verificado aquí: `tsc`, `npm run build` y `npm run test:server` sin errores (8 pruebas nuevas en `tests/autoSetup.test.ts`).
- ⚠️ NO probado con micrófono, pantalla compartida real, MonLocal/Ollama ni un teléfono: pruébalo en tu equipo antes de publicar.

## Novedades v1.9 — Mon Code más fuerte que Codex y Antigravity (en construcción)
- 🧪 **Auditores en paralelo** (esfuerzo Alto: 2, Máximo: 3). Varios agentes revisan el proyecto a la vez desde ángulos distintos (errores, requisitos, celular y uso); solo informan, no escriben, así no se pisan. Un revisor aplica lo que encontraron; si todos dicen «SIN CAMBIOS» y la prueba pasó, se omite el revisor para ahorrar mensajes. Servidor: fase `audit` en `server/codeAgent.ts`; cliente: `CodeAgent.tsx`.
- 🧪 **Revisión antes de subir a GitHub** (gratis, sin IA): `src/lib/codePreflight.ts` frena tokens, llaves privadas, `.env` y código que no compila, y avisa de archivos grandes o de sistema. Funciona al guardar cambios y al crear un repositorio subiendo el proyecto; se puede subir de todos modos marcando una casilla.
- ✅ Corrección: la prueba en navegador (abre la vista previa, la toca, saca capturas y corrige sola) YA existía para proyectos web (`codeCheck.ts`). Lo que falta es ejecutar proyectos que no son web (Node/Python).
- ⏳ Pendiente: subir el límite de ~750 KB por proyecto (hoy lo marca Firestore; el plan es comprimir el contenido de cada archivo o repartir el proyecto en varios documentos, con migración y pruebas con el emulador).
- 🧪 Escrito sin compilar: corre `npm run build` y `npm test` antes de publicar.

## Novedades v1.8 — Tienda, Mods y Monlearns
- ✅ Tienda Mon con tarjetas de acceso (icono, título, descripción) en vez de botones planos.
- ✅ Tipografías como mods (una a la vez): del dispositivo, serifa, redondeada, súper legible, código, máquina de escribir y manuscrita. Solo fuentes del dispositivo: cero descargas.
- ✅ 6 temas nuevos (Océano, Negro total, Café, Lavanda, Menta, Sakura), 3 paquetes de comandos (trabajo, programar, diversión), panel «Agua del día» y ajustes: letra grande, sin animaciones y esquinas suaves.
- ✅ 8 Monlearns nuevos: @mate, @ingles, @creador, @escritor, @viajes, @tecnico, @exposicion, @investigador.
- 🧪 Sin compilar: corre `npm run build` y `npm test`.

## Novedades v1.7 — Celular cómodo e identidad suave
- ✅ Barra del chat en celular en dos filas (modelo y esfuerzo arriba); ya no se encima. Sin «respaldo de…» bajo las respuestas.
- ✅ Personalidad más suave y en español latino; emojis con moderación y botón «Sin emojis» en Configuración → Apariencia (se manda como `emojis:false`).
- ✅ Acciones de un toque bajo cada respuesta: leer en voz alta, compartir (WhatsApp/hoja de compartir) y guardar en memoria. Foto a respuesta (botón de cámara).
- ✅ Honestidad visible: la IA marca lo que no sabe y el chip «Sin fuentes · verificar» repite la respuesta con búsqueda y fuentes.
- ✅ Monlearns nuevos: @colegio, @negocio, @foto, @cocina. Memoria más proactiva.
- ✅ Velocidad: el streaming se pinta una vez por cuadro, Mon Ligero se activa solo con ahorro de datos/2G y menos efectos en celular.
- 🧪 Escrito sin compilar: corre `npm run build` y `npm test` antes de publicar.

## Novedades v1.6.14 — Respaldo de modelos cuando uno se satura
- ✅ Si el modelo principal de un Mon-* (primera fila en «Modelos») está saturado, llega a su límite o no empieza a responder en 20 s, responde su respaldo (las filas siguientes) sin mostrar error. Antes, un 429 de un modelo pausaba TODO el proveedor, así que un respaldo del mismo proveedor (p. ej. Gemini con otro Gemini) nunca respondía.
- ✅ La pausa ahora es por modelo: 429 respeta el Retry-After (1 min si no lo da); 503/500/sin respuesta, 30 s. Mientras tanto las siguientes personas van directo al respaldo. Se ve en «Consumo» como «en pausa hasta…».
- ✅ Detecta la saturación avisada dentro del stream con HTTP 200 (Gemini) y los 400 con texto de saturación. Claves malas (401/403) o modelos inexistentes (404) no se toman como saturación.
- ✅ Orden: principal → sus respaldos → los demás modelos Mon del plan. Cada modelo se prueba una sola vez por mensaje (sin vueltas).
- ✅ Pruebas: 5 unitarias nuevas y 7 de extremo a extremo nuevas en `tests/fallback.e2e.test.ts` (emulador de Firestore).

## Novedades v1.6 — //adminMon// y panel sin redeploy
- ✅ `//adminMon//` en el chat abre el panel (frase una vez por dispositivo, 30 días; nunca se envía a la IA).
- ✅ Claves de API guardadas en el panel (`secrets/providers`, ilegible para cualquier navegador; Vercel tiene prioridad). Frase del panel guardada solo como huella SHA-256.
- ✅ Configuración en vivo (`config/public`): aviso, mantenimiento, Mon Pics/Stickys, tope global de imágenes, invitados, agente de Mon Code, publicar apps, sugerencias.
- ✅ Pestañas nuevas: Manual y instalación (estado, claves, Vercel, reglas/índices de Firebase, guía, notas), Configuración, Apps publicadas.
- ✅ Pruebas: 77 unitarias, 24 de reglas, e2e panel 23, navegador 13 (escritorio y móvil), y se repitieron todas las anteriores sin fallos.


## Novedades v0.5 — Lista para publicar (Vercel + Firebase)
- ✅ **`PUBLICAR.md`**: guía paso a paso para publicar (Firebase + Vercel), con lista de revisión y soluciones a errores comunes.
- ✅ **Funciones en Node 24.** Antes usaban Node 20, que Google dejó de admitir el 30 oct 2026: no se habrían podido desplegar. Todas las pruebas se repitieron con Node 24.
- ✅ **`vercel.json`**: rutas de la app, caché de un año para archivos con huella, el service worker siempre fresco y cabeceras de seguridad (nosniff, anti-iframe, HSTS, permisos de cámara/micrófono bloqueados; compatible con el inicio de sesión con Google en ventana emergente).
- ✅ **Carga más ligera**: el código se divide en partes (React, Firebase, Markdown, panel) y ya no aparece el aviso de paquete demasiado grande.
- ✅ Si una pantalla falla, aparece «Algo salió mal · Recargar» en vez de una página en blanco. Metadatos para compartir el enlace (título, descripción e imagen).
- ✅ **Hacerte administrador con un botón** (Configuración → Cuenta), sin usar la consola de Google Cloud. Probado: la cuenta del creador se activa y cualquier otra cuenta es rechazada por el servidor.
- ✅ Panel del administrador **en celular**: ocupa toda la pantalla y ya no se sale por la derecha; al abrir una conversación se oculta la lista. Las respuestas se ven con formato (negritas, código).
- ✅ Revisión en navegador real a 390 px (chat, menú, planes, panel) y escritorio, sin errores de consola.
- ⚠️ Vercel Hobby (gratis) es solo para uso no comercial: si cobras los planes, Vercel te pide el plan Pro. Alternativa: Firebase Hosting (ya configurado).
- ⛔ Sigue faltando probarlo con tu proyecto real de Firebase y tus claves (pasos de `PUBLICAR.md`).


Leyenda: ✅ terminado y probado · 🟡 escrito, compila, pero NO probado contra Firebase/proveedores reales · ⏳ pendiente · ⛔ bloqueado por datos/credenciales tuyas · 🧪 escrito pero sin compilar todavía

## Límites por plan (v0.4)
| Plan | Mensajes/día | Mensajes/mes | Caracteres por mensaje | Tokens por respuesta |
|---|---|---|---|---|
| Gratis | 30 | 600 | 8 000 | 1 024 |
| Pro | 300 | 8 000 | 24 000 | 4 096 |
| Coding | 600 | 15 000 | 32 000 | 8 192 |
| **Max** | **ilimitados** | **ilimitados** | 40 000 | 8 192 |
- ✅ Se editan en el panel → Consumo → «Límites de mensajes por plan» (casilla «Mensajes ilimitados» por plan). Probado con emuladores.
- ⚠️ Si ya habías guardado límites en `config/planLimits`, esos valores mandan sobre estos: revísalos en el panel.
- ⚠️ Los límites gratuitos de los proveedores siguen aplicando a todos. Un usuario Max muy activo puede agotar la cuota gratuita del día de un modelo para los demás; vigílalo en «Consumo».

## Novedades v0.4 — Panel del creador: buscador, modo operador y consumo
- ✅ **Buscador global** (panel → «Buscar»): proveedores, modelos reales y su consumo de hoy, modelos Mon-* y a qué están conectados, usuarios (inicio de correo/usuario/nombre o UID exacto), conversaciones, juegos, códigos y auditoría, con atajos a cada sección.
- ✅ **Modo operador** (panel → «Conversaciones»): ves las conversaciones en vivo, qué modelo Mon eligió el usuario y qué proveedor/modelo real respondió cada mensaje. «Tomar control» → contestas tú; los mensajes del usuario no van a la IA ni gastan cuota. «Devolver a Mon IA» → la IA contesta lo pendiente con todo el contexto. Al salir de la conversación, cerrar el panel o la pestaña se devuelve sola; si el navegador se cierra de golpe, la IA retoma en ≤ 90 s. Solo un administrador a la vez por conversación. Inicio y fin quedan en la auditoría.
- ✅ **Transparencia**: tus mensajes aparecen como «👤 Equipo Mon» y el usuario ve un aviso mientras lo atiendes. El pie del chat dice que el equipo puede revisar y atender conversaciones. (Hacerlo pasar por la IA sin avisar no se implementó: ver nota al final.)
- ✅ **Consumo** (panel → «Consumo»): barras de solicitudes/día, tokens/día y solicitudes/minuto de cada modelo real contra los límites gratuitos que declaraste; usuarios con más mensajes hoy; editor de límites de mensajes por plan.
- ✅ **Sin límite**: tú (administrador) usas todos los modelos sin tope de mensajes. Puedes marcar a cualquier usuario «Sin límite de mensajes» (pestaña Usuarios). Los límites gratuitos de los proveedores se siguen respetando siempre: quitarlos implicaría pagar.
- ✅ Modo emulador para desarrollo (`VITE_USE_EMULATORS=true` + `firebase emulators:start`).
- ✅ **Probado de verdad** (6 dic 2026): 36/36 pruebas de funciones, 14/14 de reglas, **20 comprobaciones de extremo a extremo** con los emuladores de Auth/Firestore/Functions y un proveedor de IA simulado (tomar control, responder, devolver, caducidad de 90 s, dos administradores, sin límite, consumo, auditoría) y recorrido en navegador real del panel y del chat sin errores de consola.
- ⚠️ Antes de usarlo en producción: `firebase deploy --only firestore:rules,firestore:indexes,functions`. Los índices nuevos (conversaciones de todos los usuarios y consumo por día) tardan unos minutos en crearse.
- ℹ️ Los contadores anteriores a v0.4 no tienen el campo de día: la pestaña Consumo empieza a mostrar datos desde el primer mensaje tras desplegar.

## Novedades v0.3 — Recomendador de juegos y pulido de la IA
- 🟡 **Catálogo de juegos del clan** (colección `games`): lo cargas tú en el panel → pestaña «Juegos» (formulario o importación JSON; ver `juegos.ejemplo.json`). Borradores invisibles para todos.
- ✅ **Mon IA recomienda juegos**: el servidor inyecta el catálogo publicado en el prompt (`functions/src/games.ts`, caché de 60 s, máximo 60 juegos / 9 000 caracteres para cuidar la cuota gratuita). Recomienda 1–3 juegos con el porqué y el enlace; **nunca inventa** juegos ni enlaces; si el catálogo está vacío lo dice.
- 🟡 **Página «Juegos del clan»**: tarjetas con portada, estado (beta/en desarrollo), géneros y plataformas, búsqueda, filtro por género, botón «Jugar» y «Pregúntale a Mon», y atajos de ánimo («Algo rápido», «Con amigos», «Sorpréndeme»…) que abren un chat nuevo.
- ✅ **Prompt del sistema reescrito**: estilo más claro (respuestas al grano, una sola pregunta si algo es ambiguo, emojis con moderación), usa el nombre de pila del usuario (limpiado), no se presenta como otro asistente y protege sus instrucciones.
- 🟡 **Chat**: sugerencias de inicio, caja de texto que crece sola, Enter no envía mientras se compone un acento/IME.
- ✅ Reglas: `games` legible si está publicado; escritura solo admin con validación (título, estado, enlaces `https`). Pruebas nuevas en `functions/src/games.test.ts` y `tests/rules.test.ts`.
- ✅ **Verificado (6 dic 2026)**: `npm run build` sin errores, `tsc` de funciones sin errores, **27/27** pruebas de funciones y **12/12** pruebas de reglas en el emulador (incluidas las de `games`). 🟡 Las pantallas de juegos y chat siguen sin probarse con un proyecto Firebase real.
- ⛔ **Faltan tus juegos**: Mon IA no conoce ninguno hasta que los cargues.

## Qué se ejecutó de verdad
- ✅ `npm run build` (TypeScript estricto + Vite): sin errores. Funciones: `tsc` sin errores.
- ✅ 17 pruebas automáticas del backend (enrutador gratuito, cuotas, 402/429, OpenRouter `:free`, planes cumulativos, vencimiento de planes, streaming SSE).
- ✅ Interfaz abierta en un navegador real (escritorio y móvil, 390 px): sin errores de consola; menú móvil funciona.
- 🟡 **No se ejecutó**: login con Google, chat real con streaming, subida de foto, panel admin con datos, funciones desplegadas. Requieren tu proyecto Firebase y tus claves.
- ✅ **Pruebas de reglas (`tests/rules.test.ts`)**: 12/12 en el emulador de Firestore/Storage (el emulador también compila las reglas, así que no tienen errores de sintaxis).

## Etapa 1 — Base y diseño
- ✅ Estructura modular, modo oscuro/claro (se guarda por usuario), menú lateral, diseño móvil con menú deslizable, indicador de conexión, estados de error, animaciones suaves (respeta «reducir movimiento»).
- ✅ PWA: manifest, service worker (solo estáticos propios; nunca Firebase ni respuestas de IA), iconos.
- ⛔ **Logo**: los iconos actuales son un marcador de posición (una «M»). Falta tu archivo gráfico original; el texto «Mon IA» / «De Clan Peluche x Codemon Studios» ya está en el menú.

## Etapa 2 — Cuentas y chat
- 🟡 Login con Google, perfil sincronizado, nombre, nombre de usuario único (por función), foto de perfil.
- 🟡 Chat: crear, renombrar, buscar, eliminar, historial en Firestore, streaming, Markdown con bloques de código y botón copiar, copiar respuestas, editar mensajes, regenerar, detener, selector de modelo bloqueado por plan.
- 🟡 Seguridad de datos: el cliente no puede escribir mensajes, ni cambiar plan/rol/vencimiento/suspensión, ni tocar contadores de uso (reglas + funciones).
- ⏳ Adjuntar fotos y documentos, analizar imágenes, generar archivos/imágenes/documentos descargables.

## Etapa 3 — IA gratuita
- ✅ Lógica del enrutador y protecciones de coste (ver README). 🟡 Adaptadores (Gemini, Groq, Cerebras, SambaNova, OpenRouter vía API compatible con OpenAI) y failover antes del primer token.
- 🟡 Fichas por proveedor (límites, restricciones, fechas de verificación, estado), activar/desactivar, asignación Mon-* → modelos verificados, contadores por modelo y por usuario.
- ⛔ **Límites gratuitos reales**: no se escribieron en el código porque no se pudieron verificar (Gemini solo los publica dentro de AI Studio; Groq indica que los suyos de la documentación son de referencia). Los introduces tú.
- ⛔ **Identificadores de modelo**: ninguno está preasignado. Salen del botón «Verificar», que consulta el catálogo real del proveedor.
- ⏳ Hugging Face y Cloudflare Workers AI (no integrados: no se verificó que sea imposible un cobro). Generación de imágenes gratuita.
- ⚠️ Los **límites por plan** (mensajes/día, etc.) son valores iniciales propuestos por mí, no verificados contra cuotas reales. Se editan en `config/planLimits` de Firestore.

## Administración y pagos
- 🟡 Panel: proveedores, modelos Mon, pagos manuales, usuarios (buscar por correo, activar/retirar plan, suspender), códigos promocionales. Todo con verificación en servidor, auditoría (`auditLogs`) y rol por *custom claim*.
- 🟡 Pagos manuales: la solicitud queda pendiente; tú confirmas indicando plan y **monto recibido** (debe cubrir el precio); queda registrado quién y cuándo; renovar suma días.
- 🟡 Códigos promocionales: un uso por usuario, máximo de usos, expiración, activar/desactivar.
- ⛔ Pagos automáticos (Recurrente, QPayPro, NeoNet…): no investigados ni integrados; necesitan que elijas pasarela y aportes credenciales.
- ✅ Consumo por usuario y por modelo en el panel (v0.4). ⏳ Historial detallado, reembolsos, App Check obligatorio (la opción existe en el cliente pero no se exige en el servidor).

## Pendiente completo (etapas siguientes)
- ⏳ Proyectos (normales y de programación) · ⏳ **Mon Code** (necesita un entorno de ejecución aislado con límites de CPU/memoria/tiempo/red; no se simuló) · ⏳ Enciclopedia de Clan Peluche y comando `///Learn-New///` (con vista previa, contradicciones y versiones; sigue pendiente tu decisión sobre su modalidad) · ⏳ Cámara de Mone.
- Mientras no exista la enciclopedia, Mon IA recibe la instrucción de **no inventar canon** y de decir que aún no tiene esa información.

## Decisiones tuyas que necesito
1. ¿Aceptas que las Cloud Functions requieren plan Blaze de Firebase (con presupuesto y alerta)? Sin funciones no hay chat seguro.
2. Mostrar o no «vía proveedor · modelo» bajo cada respuesta (hoy se muestra, por transparencia: los nombres Mon-* son comerciales).
3. Tu archivo de logo y la pasarela de pago elegida.

## Nota sobre el modo operador
Se pidió que el usuario no pudiera notar que responde una persona. No se implementó así: hacerse pasar por la IA ante usuarios (posiblemente menores) mientras una persona lee y contesta en secreto es engañoso, y en muchos países choca con leyes de protección de datos y de consumidores. La versión actual hace lo mismo en la práctica (tomas el control cuando quieras y lo devuelves a la IA) pero de forma transparente.


## v1.1 — Enciclopedia de Clan Peluche y //learn// (probado)
**Hecho y probado (emuladores + proveedor de IA simulado):**
- Enciclopedia en Firestore (`knowledge`, `knowledge/{id}/versions`, `knowledgePrivate`, `knowledgeImages`, `knowledgeTrash`, `knowledgeProposals`): 23 categorías + propias, estados CANON/TEORÍA/PENDIENTE/ARCHIVADO, alias, etiquetas, relaciones, fuentes, notas privadas, imágenes, historial y restauración, papelera, importar/exportar JSON, auditoría.
- Canon inicial ampliado y corregido: Sora no existe; los ocho maestros ya están identificados y ordenados. La enciclopedia completa de esta versión contiene 122 entradas.
- Solo los creadores modifican el canon (servidor); las reglas impiden escribirlo desde el navegador.
- Recuperación: antes de cada respuesta se buscan solo las entradas relevantes (nombre, alias, etiquetas, palabras, una capa de relaciones) para todos los modelos Mon; nunca se carga toda la enciclopedia. Lo archivado no se usa.
- //learn// y ///Learn-New///: borrador con IA, vista previa editable, cambios y contradicciones señalados, confirmar como canon/teoría o cancelar; los usuarios solo proponen. Si la IA falla, el dato se guarda tal cual para revisarlo. Al actualizar nunca borra alias, etiquetas, relaciones ni fuentes.
- Estados de trabajo reales en el chat («Consultando enciclopedia», «Escribiendo respuesta», «Preparando propuesta»).
- Transiciones al cambiar de sección.
- Pruebas: 55 unitarias, 18 de reglas, 25 de enciclopedia/learn, 17 de funciones, 9 de invitados, 6 de administradores; capturas de escritorio y celular sin errores de consola.

**Pendiente (siguientes etapas):** archivos descargables (ZIP, PDF, DOCX, XLSX, PPTX…), Mon Code con proyectos de varios archivos, explorador, editor con resaltado y vista previa movible, agente de programación, IA personalizable (sandbox), adjuntar fotos en Mon Pics, panel de proyectos y archivos.
**No se puede gratis (desactivado):** vídeos con IA — no hay una API de vídeo gratuita y legítima sin tarjeta; Firebase Storage — exige el plan Blaze.


## v1.2–v1.3 — Comandos, Mon Stickys, Sandbox, archivos y Mon Code profesional (probado)
- Comandos con «/» locales (no llegan a la IA): 23 comandos con autocompletado.
- Mon Stickys: generación (Cloudflare, cupo compartido), recorte de fondo liso, contorno, texto, 8 animaciones; descarga PNG, WebP (WhatsApp) y GIF transparente.
- Conejitos nuevos: Stickys (stickers pegados y mini stickers animados) y Chat (globo de texto y multitarea).
- Sandbox de IA: IA propias con instrucciones, modelo Mon, esfuerzo e ideas para empezar; sus reglas no pueden saltarse las de Mon IA ni revelar proveedores.
- Mon Pics: transformar una foto (modelo img2img de Cloudflare; probado con un Cloudflare simulado).
- Archivos: detección de archivos con nombre en las respuestas, rutas seguras, ZIP con carpetas; exportación a PDF, DOCX, PPTX, XLSX, CSV, MD y TXT (verificados: los archivos abren con la firma correcta).
- Mon Code: proyectos en Firestore (≤ ~750 KB), explorador (crear, renombrar/mover, copiar/pegar, duplicar, borrar, carpetas, búsqueda), editor CodeMirror (colores, números, buscar/reemplazar, autocompletar, errores de sintaxis), pestañas, vista previa a la izquierda/derecha/abajo/oculta, redimensionable, maximizable, celular/escritorio y en otra pestaña (siempre aislada), consola, historial con restauración, importar/exportar ZIP. Agente: plan, archivos completos, revisión por archivo (+/− líneas), cancela, y corrige errores de la consola (una vez automática).
- Errores corregidos durante las pruebas: la revisión de errores del agente leía una consola antigua; el mensaje de éxito salía como advertencia; botones del celular desbordados.
- Pruebas: 70 unitarias, 21 de reglas, 21 + 9 + 25 + 6 + 8 de extremo a extremo, y recorridos visuales sin errores de consola.

**Pendiente o no posible gratis:** vídeos con IA (no hay API gratuita legítima); ejecución de código en servidor (solo navegador aislado); Firebase Storage (exige Blaze).
**Dependencias:** `npm audit` marca avisos en partes que no se usan aquí (servidor gRPC de Firestore y lector de imágenes JXL/HEIF de pptxgenjs).


## v1.4 — Editor de fotos, artefactos y apps instalables (probado)
- Editor de Mon Pics (navegador): 8 ajustes, 12 filtros, 6 recortes, giro/volteo, texto con contorno, deshacer/rehacer, descargar PNG/JPG/WebP, guardar copia (servidor `savePicture`, máx. 300 por galería, sin cupo de IA).
- IA en una zona: máscara pintada → modelo de relleno de Cloudflare (`stable-diffusion-v1-5-inpainting`); probado con Cloudflare simulado.
- 20 estilos de creación + ideas al azar.
- Artefactos en el chat (vista en vivo aislada, pantalla completa, abrir en Mon Code, publicar).
- Apps publicadas en `/a/{id}` con manifiesto PWA (`GET /api/appManifest?id=`), marco aislado (comprobado: la app no puede leer la página de Mon IA), panel de información con instalar y compartir; volver a publicar un proyecto actualiza la misma dirección.
- Pruebas: 70 unitarias, 22 de reglas, 21 + 9 + 25 + 6 + 9 + 8 + 10 de extremo a extremo; recorrido visual sin errores.
- Corregido antes de entregar: la búsqueda de apps por proyecto habría pedido un índice nuevo en Firebase; ahora no hace falta.
- Limitación: el ícono de las apps instaladas es el de Mon IA (el nombre y el color sí son de la app).


## v1.5 — PWA descargables y apps publicadas con ícono propio (probado)
- `src/lib/pwa.ts`: manifiesto, service worker sin conexión (versión según el contenido), inyección en index.html sin duplicar, LEEME; íconos PNG dibujados en el navegador.
- Apps publicadas: íconos propios guardados con la app y servidos en `GET /api/appIcon?id=…&k=192|512|mask`; el manifiesto los usa.
- Verificado con Chrome sobre la PWA descargada y servida en local: 0 errores de instalabilidad, íconos 200 image/png y la app abre sin internet.
- Pruebas: 74 unitarias, 22 de reglas, 21 + 9 + 25 + 6 + 9 + 8 + 11 de extremo a extremo.

## v1.6.2 — MonLocal Windows (prototipo de integración)
- 🟡 Configuración de usuario: selector Nube / Local Computadora / Local Teléfono; la selección se guarda en el dispositivo.
- 🟡 Configuración comprueba el servicio MonLocal local en `127.0.0.1:32145`; avisa que el chat principal aún no se enruta al motor local.
- 🟡 Panel admin → MonLocal: habilitar función, Modo Ligero, descargas asistidas y asignación editable de los nueve alias Mon a IDs de modelos locales, con contexto y RAM mínima.
- 🟡 Nuevo proyecto Electron `monlocal/`: app de escritorio y puente local limitado a loopback con `/health`, `/models` y `/chat`; origen web restringido.
- ⏳ Pendiente: instalar/gestionar Ollama desde el instalador MonLocal con consentimiento, integrar el chat principal (historial, streaming y guardado local), asociar alias con config del administrador, descargar modelos por dispositivo, firmar/compilar instalador Windows y pruebas en Windows real.
- ⏳ MonLocal Android todavía no implementado.
- ⚠️ Esta entrega es código fuente de prototipo, no un instalador `.exe` terminado ni una función local lista para usuarios finales. No desplegar en producción todavía.


## Prototipo v1.6.2 — MonLocal Arduino (🧪 pendiente de compilar/probar)
- 🧪 Se añadió la pestaña **Arduino Local** con una guía paso a paso: instalación de Arduino CLI, conexión USB, selección de placa/puerto, instalación del core, edición/copia del sketch, compilación, carga confirmada y verificación del LED.
- 🧪 Ejemplos incluidos: Blink con LED integrado, mensaje serial y botón en pin 2.
- 🧪 Puente de escritorio: endpoints locales para comprobar Arduino CLI, detectar puertos, instalar cores permitidos y compilar/cargar sketches. Los comandos se ejecutan sin shell y con listas permitidas de placas/cores/puertos.
- 🧪 Placas iniciales: UNO R3, Mega 2560, Nano ATmega328P y UNO R4 WiFi/Minima. ESP32 y otras placas todavía no están integradas.
- ⏳ Falta empaquetar y probar el instalador de Windows en un PC real, verificar los cores y puertos con placas físicas, implementar monitor serial y ampliar soporte a ESP32/otras placas. Android sigue para la siguiente etapa.
- ⚠️ La instalación de dependencias de esta sesión agotó el tiempo; no se pudo ejecutar `npm run build` ni generar un instalador `.exe`. No desplegar este prototipo en Vercel todavía.


## v1.6.3 — Chat multimodal, Mon Pics configurable y Mon Code por modos

- Chat: representación segura de imágenes Markdown y encuestas interactivas locales (`mon-poll`).
- Enciclopedia: al preguntar por la apariencia de una ficha con imágenes, el servidor adjunta hasta dos imágenes a la respuesta guardada para mostrarlas en el chat.
- Mon Pics: selector de modelo para generación (Flux Schnell) y transformación de fotos (Stable Diffusion img2img); el modo de edición requiere foto. Configuración de modelo predeterminado y guía de estilo desde el panel admin.
- Mon Code: selector Automático/Crear/Corregir/Explicar/Optimizar y guía adicional configurable por el administrador.
- Enciclopedia JSON: 68 entradas; se agregaron Kunan, Esferas de Poder, réplica física, máquinas expendedoras, prototipo Arduino y recolectores; se consolidó una ficha duplicada y se reparó la referencia de rangos.
- Verificación pendiente en entorno con dependencias: `npm ci`, `npm run test:server` y `npm run build` no pudieron completarse en este entorno porque la instalación de paquetes agotó el tiempo. No se declara build ni pruebas completas.


## 1.6.4 — Interacciones especiales
- Panel de administración para definir reglas por frase, inicio de mensaje o pregunta.
- Tarjetas de chat con notas, imágenes (arriba o al lado), audio, video y botones de acción.
- Adjuntos desde el panel a Firebase Storage; se incluyen reglas `storage.rules`.
- Las interacciones se leen desde `config/public` y se actualizan en vivo.
- Pruebas añadidas a la normalización de configuración.


## Novedades v1.6.5 — Biblioteca visual y encuestas conectadas
- 🟡 Biblioteca de imágenes en Configuración: hasta 40 imágenes propias o importadas desde la enciclopedia, guardadas en Firebase Storage; se pueden seleccionar en reglas especiales.
- 🟡 Mon IA recibe los nombres y URLs HTTPS de la biblioteca y puede usarlos en Markdown o tarjetas `mon-card` cuando sean pertinentes.
- 🟡 Las reglas especiales mantienen activadores por frase, inicio o pregunta; las tarjetas pueden ser modernas, post-it u hoja, con imagen arriba/al lado, audio, video y botones.
- 🟡 `mon-poll` permite enviar la selección a Mon IA para continuar la conversación; no crea resultados compartidos/globales.
- ⚠️ Las URLs copiadas desde Chrome deben apuntar directamente a un archivo de imagen y permitir inserción externa.
- 🧪 Tests/build no se han podido ejecutar en este entorno porque las dependencias npm no están instaladas.

## 1.6.6 — Mon Pics en chat y transiciones de audio

- Mon Pics queda disponible como herramienta del chat y conserva su pestaña/estudio independiente.
- El chat permite generar con el texto del compositor; Mon IA puede emitir una tarjeta `mon-image` que solicita confirmación antes de gastar una generación.
- Las imágenes generadas quedan en `users/{uid}/pics` y el historial almacena solo el ID de la imagen; el cliente la lee desde su propia galería. La función `generatePicture` crea el mensaje de chat con Admin SDK para respetar las reglas Firestore existentes.
- Fade In/Out configurables independientemente para audio y para audio de vídeo, con rango 0–30 000 ms.
- Verificación: transpile sintáctico TypeScript/TSX de los archivos fuente; falta instalación de dependencias para ejecutar build y Vitest completos.

## 1.6.7 — Modo operador con multimedia + auditoría

**Nuevo: en una conversación que tomaste («Tomar control»), puedes enviar todo lo que envía Mon IA y más:**
- ✅ Texto con formato Markdown (negritas, listas, tablas, enlaces, imágenes por URL).
- ✅ Fotos (botón o pegar con Ctrl+V), audio, video y cualquier archivo (PDF, ZIP, documentos…), hasta 10 por mensaje.
  Con Firebase Storage se suben a `chat-attachments/{uid}/{chatId}/` (≤ 50 MB c/u). Sin Storage, las fotos se comprimen y los archivos pequeños (≤ ~550 KB en total) van dentro del mensaje; los archivos de texto/código se insertan como archivo descargable.
- ✅ Encuestas (`mon-poll`), tarjetas con nota/imagen/audio/video/botones (`mon-card`), propuesta de imagen de Mon Pics (`mon-image`), imágenes de la biblioteca, y archivos de código/apps (con artefacto en vivo si es `index.html`).
- ✅ Vista previa exacta de cómo lo verá la persona antes de enviarlo. Los mensajes siguen apareciendo como «👤 Equipo Mon».
- ✅ La persona ahora puede mandarte fotos mientras la atiendes (el servidor ya lo permitía; el botón estaba bloqueado).
- ✅ Cuando devuelves el chat a la IA, ella sabe qué adjuntos enviaste (ve los nombres, no los archivos).

**Errores corregidos en la auditoría:**
- ⛔→✅ `npm run build` fallaba (import sin usar en `InteractionCard.tsx`).
- ✅ El panel de Conversaciones no mostraba las fotos que mandaba el usuario, ni las imágenes de Mon Pics/enciclopedia de las respuestas.
- ✅ Si el administrador tenía el «modo local» elegido, TODO el panel (tomar control, responder, usuarios, pagos…) fallaba con «requiere el modo Nube». Ahora solo se bloquean las acciones que usan IA en la nube (chat, Mon Code, Mon Pics).
- ✅ Preguntar por el aspecto de un personaje con imagen en la enciclopedia hacía fallar la respuesta entera si el modelo Mon no tenía rutas con visión. Ahora los modelos sin visión responden sin la imagen.
- ✅ `deleteChat` no validaba el identificador de la conversación.
- ✅ Enlace «ficha verificada» de MonLocal: solo se aceptan direcciones http(s).
- ✅ La encuesta decía «Enviar respuesta a Mon IA» aunque estuviera atendiendo una persona.

**Pruebas ejecutadas (8 dic 2026):** `npm run build` sin errores · 84/84 unitarias del servidor · 25/25 reglas de Firestore · 3/3 reglas de Storage (nuevas) · prueba de extremo a extremo del operador con emulador (nueva: `npm run test:e2e`) · recorrido en navegador real (escritorio y 390 px) del nuevo compositor sin errores de consola.

⚠️ **Al desplegar:** publica las reglas de Storage actualizadas: `firebase deploy --only storage`. Sin `VITE_FIREBASE_STORAGE_BUCKET` funciona igual, con el límite de tamaño de arriba.
⚠️ No verificado: Storage real de tu proyecto, MonLocal/Arduino en Windows real (siguen como prototipo, igual que en 1.6.6).


## 1.6.8 — Canon completo de Clan Peluche (revisión de la versión de ChatGPT)
- ✅ Se unió el canon ampliado (122 entradas) con la 1.6.7 sin perder el modo operador ni ninguna otra función.
- ✅ Recuperación por temas basada en categorías y etiquetas: «todos los rangos», dominios, Black Flash, Kunan, Técnicas V, TKI, maldiciones, monstruos, torneos, maestros y cosmología llegan completos a la IA.
- ✅ Índice de la enciclopedia en el prompt (config/knowledgeIndex, 1 lectura). Se quitó el resumen del canon escrito en el código.
- ✅ «Cargar / actualizar canon oficial»: crea lo que falta, actualiza solo textos antiguos conocidos, nunca pisa ediciones del propietario, conserva imágenes y reindexa.
- ✅ Corregidos: etiquetas recortadas a 20, delta incompleto (3 entradas), datos del propietario perdidos al reescribir, maestros sin relaciones, «Sora no existe» sin respaldo, export original sobrescrito.
- ✅ Pruebas: build, 97/97 servidor, 25/25 reglas Firestore, 3/3 Storage, 2/2 extremo a extremo con emulador (incluida la migración desde el export real de 68 entradas).
- ⚠️ Pendiente de tu confirmación: orden de los maestros (tus fichas dicen Mone Chocolate 5.º y Don Ardilla 6.º; «Ice Bone» no aparece en ningún archivo) y si A1 y 1A son el mismo universo.
- ⚠️ Desplegar NO cambia la base de datos: pulsa «Cargar / actualizar canon oficial» en el panel. Detalles en docs/INFORME-1.6.8.md.

## 1.6.9 — Capítulos y fichas largas: búsqueda dentro de la descripción
- ✅ Corregido: Mon IA solo conocía el TÍTULO de los capítulos de «Series y capítulos». La descripción no se indexaba, no puntuaba y, si era larga, se cortaba.
- ✅ Las descripciones se dividen en fragmentos (`knowledgeChunks`) con el nombre y la categoría de su ficha; la búsqueda mira dentro del contenido.
- ✅ Descripción de hasta 100.000 caracteres (antes 8.000); el panel muestra el contador.
- ✅ Las categorías personalizadas entran en la búsqueda cuando se nombran («capítulos», «serie»…).
- ✅ Las fichas largas llegan a la IA como `[fragmento i/N]`: los relevantes, en orden; principio/final según la pregunta.
- ✅ Las entradas antiguas se fragmentan solas la primera vez que alguien chatea (sin botones).
- ✅ Biblioteca de imágenes sin Firebase Storage (Firestore + `/api/libraryImage`), varias a la vez y por URL.
- Informe: `docs/INFORME-1.6.9.md`.

## 1.6.10 — Cada imagen con su ficha
- ✅ Corregido: preguntando por Pingüi salía la foto de Mone (se cogían las fotos de las 3 primeras fichas encontradas).
- ✅ Las fotos de la enciclopedia salen solo de las fichas NOMBRADAS en el último mensaje («Mone Chocolate» no trae las de Mone).
- ✅ La IA recibe cada foto con el nombre de su ficha y su pie de foto, y la coloca donde habla de esa ficha (`/api/knowledgeImage`).
- ✅ Las fotos aparecen con su nombre debajo; si la IA no las coloca, van al final (solo en preguntas sobre el aspecto).
- ✅ Biblioteca: campos «Quién o qué aparece» y «Descripción»; a la IA solo le llegan las pertinentes (máx. 8), no las 100.

## 1.6.11 — Dictado por voz y Mon Code más cómodo
- ✅ Botón de micrófono (como ChatGPT) en el chat, Mon Code, Mon Pics, Mon Stickys, editor de fotos, Arduino, modo operador y la descripción de la enciclopedia.
- ✅ Transcribe con Whisper de Groq (`transcribe`, usa GROQ_API_KEY); si no hay clave o falla, usa el reconocimiento del navegador. Límite: 150 dictados/día (15 invitados), máx. ~4 min.
- ✅ `vercel.json`: `microphone=(self)` (antes el micrófono estaba bloqueado).
- ✅ Mon Code: el panel de Archivos/Agente se arrastra para cambiar el ancho, se agranda con un botón y se puede poner a la izquierda o a la derecha.
- ✅ El agente entrega los programas como artefactos: la app funcionando y las tarjetas de archivo, antes de aplicar.

## 1.6.12 — Mon Pics: modelos normales y de respaldo configurables
- ✅ Nueva pestaña del panel **Mon Pics**: cada tarea (crear + Mon Stickys, transformar foto, cambiar zona pintada) muestra su modelo normal y la lista de respaldos en orden.
- ✅ Vienen con los modelos normales de siempre (FLUX.1 schnell, SD 1.5 img2img, SD 1.5 inpainting); «Restaurar modelos normales» vuelve a ellos.
- ✅ Añadir respaldos del catálogo (SDXL Lightning, DreamShaper 8 LCM, SDXL base 1.0) o escribir cualquier `@cf/autor/modelo`; subir, bajar, quitar (máx. 6 por tarea).
- ✅ Botón **Probar** por modelo: genera una imagen de prueba (o transforma una foto/máscara dibujada en el navegador) y muestra el resultado, el tiempo y el tamaño.
- ✅ Estado por modelo: veces que funcionó/falló, último error y tiempo. Consumo global de hoy.
- ✅ Calidad: pasos de FLUX (1–8) y pasos al transformar fotos (5–20).
- ✅ `generatePicture` prueba la cadena en orden (ocupado, caído, lento, respuesta vacía o imagen demasiado grande → siguiente; 401/403 se detiene). Cabe en los 60 s de Vercel. Devuelve el cupo si todos fallan. Cada imagen guarda `engine` (modelo real) y `fallback`.
- ⚠️ Los respaldos del catálogo no se probaron contra Cloudflare real desde aquí: usa «Probar» en el panel antes de dejarlos.

## 1.6.13 — Errores honestos, respaldo automático del chat y Local Teléfono funcionando
- ✅ El chat ya no dice «muy ocupada» por cualquier fallo: claves malas, modelos inexistentes o proveedores desactivados → «Este modelo no está disponible ahora» (`providers_unconfigured`); solo los límites y caídas temporales dicen que es temporal.
- ✅ Respaldo automático: si el modelo elegido no responde, contesta otro modelo Mon del plan de la persona (el mensaje muestra «respaldo de …»). Sigue sin usar nunca proveedores de pago.
- ✅ Cada proveedor guarda su último error (panel → Proveedores IA explica qué significa).
- ✅ Mon Pics: el 403 de Cloudflare visto en producción ahora dice que la clave no tiene permiso, no «ocupado».
- ✅ **Local Teléfono funciona**: llama.cpp en WebAssembly (wllama 4.0.0) dentro del navegador; modelos Qwen2.5 0.5B/1.5B (Apache-2.0) descargados de Hugging Face y guardados en el navegador; funciona sin Internet; chats solo en el aparato. Probado con descarga y respuestas reales en Chromium (perfil Pixel 7). ⚠️ No probado en un teléfono físico.
- ✅ MonLocal: cabecera `Access-Control-Allow-Private-Network` para que Chrome deje a la web hablar con 127.0.0.1.
- Guía: `docs/MODO-LOCAL.md`.


## 1.9.8 — Terminal local compartida (candidata)
- ✅ Acceso común desde el botón superior, el menú lateral y el comando `/terminal` del chat.
- ✅ MonLocal 0.5.0 ejecuta comandos aprobados en PowerShell, zsh o bash, desde una carpeta escogida mediante diálogo nativo.
- ✅ Límites: dos procesos activos o esperando aprobación, 10 minutos por proceso, salida acotada y retención temporal de trabajos.
- ✅ `.env.production` restaurado byte por byte desde el ZIP original 1.9.5; contiene la configuración pública Firebase `VITE_FIREBASE_*` y permanece permitido por `.gitignore`.
- ✅ El instalador Electron incluye `terminal.cjs`; cada comando muestra el texto completo en el diálogo nativo.
- 🧪 Pruebas de terminal: 6/6; comprobaciones de sintaxis Node y transpilación sintáctica de los archivos frontend modificados.
- ⚠️ Pendiente: build completo, pruebas reales en Windows, empaquetado NSIS, E2E, revisión integral Firebase y prueba de carga 200 usuarios. No equivale aún a un agente Claude Code completo ni a una TTY interactiva.

- Mon Chrome 1.0.2 registra dinámicamente el puente solo en el origen exacto vinculado.
- Las URL de pestañas eliminan parámetros de consulta que pueden contener tokens o credenciales.
- El estado de sesión comprueba el token recibido.
- El selector de modos explica con claridad qué herramientas están realmente conectadas al chat.
- Sigue pendiente el build completo, emuladores Firebase, E2E y carga de 200 usuarios.
