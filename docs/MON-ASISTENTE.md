# Mon IA como asistente del teléfono

App de Android (`android-mon/`, Android 8 o más nuevo) que aparece en «App de asistente digital», despierta con «Hey Mon», «Mon IA» o «Jarvis», contesta preguntas y controla el teléfono y una tele Samsung.

## Ponerla
1. Instala `Mon-IA-Android.apk`. Android pide permitir instalar desde esa app (navegador o archivos).
2. Abre Mon IA y completa la lista «Encender a Mon»: micrófono, **App de asistente digital → Mon IA**, notificación, batería sin restricciones, control del teléfono y contactos.
3. Si al encender el control del teléfono sale «Configuración restringida»: Info de la app → tres puntos → Permitir configuración restringida, y vuelve a intentarlo.
4. Elige la voz. La voz humana (63 MB) se baja una vez.
5. Con la tele encendida y en el mismo wifi, toca «Buscar mi tele» y en la tele elige Permitir.
6. Toca «Vincular» para conversar y pedir tareas de varios pasos (usa los mensajes de tu plan).

## Qué se le puede decir
- Tele: «apaga la tele», «sube el volumen de la tele», «canal siete en la tele», «abre Netflix en la tele», «pausa». Durante 90 segundos después de hablar de la tele no hace falta repetir «la tele».
- Teléfono sin gastar mensajes: abrir apps, alarmas, temporizador, volumen, linterna, música, hora, batería, captura, atrás, inicio, llamar.
- Con la cuenta: preguntas y tareas como «abre WhatsApp y escríbele a Ana que ya voy».

- Comandos rápidos: «crea un comando», «cuando diga modo cine apaga la linterna y luego abre Netflix en la tele», «qué comandos tengo», «borra el comando modo cine». También en la pestaña Comandos. Hasta 40, de 10 pasos; valen «espera 5 segundos» y «di buenas noches».
- Modo activo: «Mon activo» escucha sin que lo llamen; «Mon pasivo» lo termina. Solo atiende lo que parece una orden o pregunta para él. Las palabras sueltas («pausa») piden decir el nombre.
- Jarvis: decir «Jarvis» cambia de personaje, voz y color; «Mon IA» o «Hey Mon» lo devuelve.
- Memoria: «recuerda que…», «qué recuerdas de mí», «olvida lo de…», «qué te dije antes», «borra el historial». Hay historial en la pestaña Memoria.
- Calculadora exacta (`core/Calc.kt`): «cuánto es el 15 % de 3400». La IA también la usa en vez de calcular de memoria.
- «Mon, bloquea mi teléfono» y «Mon, apaga mi teléfono» (pregunta antes). Android no deja que una app lo apague: se abre su menú y se toca el botón, así que depende del modelo.
- La lista completa sale en la app («Qué puedes decirle»), de `core/Guide.kt`; una prueba comprueba que cada ejemplo directo funcione.

## Novedades de la 1.2

- **Entiende mejor**: corrige palabras mal oídas («base el volumen» → «baja»), separa varias órdenes en una frase y nunca adivina en llamadas, apagado ni búsquedas.
- **Ver algo**: «pon Thunderbolts de Netflix» abre la app, elige el perfil (pregunta la primera vez y lo recuerda), busca, evita tráileres y le da a reproducir.
- **Automatizaciones**: recordatorios, horarios («todos los días a las 10 apaga la tele») y disparadores (cargador, audífonos, llegar a casa).
- **Del día a día**: lista de compras, notas, clima, titulares, agenda (solo lectura), «¿quién me escribió?» y responder, «¿dónde estás?», traductor, notas de reunión con aviso visible.
- **Modo gaming**: panel y mira fija. No apunta solo ni toca el juego.
- **Seguridad**: «activa seguridad» bloquea el teléfono y lo vuelve a bloquear si alguien lo abre, hasta «todo en orden». Cinco desbloqueos con PIN en 3 minutos o un reinicio la quitan, para que el dueño nunca quede fuera.

## Hologramas

«Hazme un holograma de una armadura», «mapa de San José en holograma», «ruta a mi casa en holograma», «toma fotos de mi taza para un holograma» y luego «holograma de mi taza».

- Se gira arrastrando, se acerca pellizcando, se toca una pieza para ver su nombre y, manteniéndola, se mueve. «Sepáralo» y «júntalo» lo abren y lo cierran. «En mi cuarto» pone la cámara detrás.
- Diez modelos vienen hechos y funcionan sin internet. Lo demás lo diseña la IA con piezas simples: se reconoce, pero no es un plano exacto.
- Con fotos sale un relieve por cada foto, colocado alrededor. No es un escaneo 3D completo. Las fotos se guardan en gris y pequeñas, solo en el teléfono.
- Mapas y edificios: OpenStreetMap (Nominatim y Overpass). Rutas en carro: OSRM, sin tráfico. Solo se envía el lugar pedido y, en una ruta, la salida y la llegada. La casa se guarda al decir «esta es mi casa» con el permiso de ubicación dado.

## Poderes (1.3)

«Hey Mon, poderes» (o el botón de la pantalla principal) abre la cámara y sigue tu mano. Después basta decir la palabra clave: «Orbe», «Púrpura», «Flamas»…

- **Enciclopedia**: 16 poderes listos, once de ellos de Clan Peluche según su canon. El dibujo en pantalla es una interpretación, no canon nuevo.
- **Crear**: nombre, palabra clave, aspecto (o tu propio dibujo), colores, dónde sale, cuánto dura y una programación por pasos: cada paso espera una señal (puño, mano abierta, pellizco, movimiento rápido) y hace algo (crecer, dividirse, salir disparado, explotar…).
- **Crear con una IA**: «crea un poder de un dragón que escupe fuego» y Mon IA lo programa (gasta un mensaje de la cuenta). O «Copiar para ChatGPT»: lleva el manual completo a cualquier IA, y su respuesta se pega ahí mismo. También se puede escribir el código a mano. El formato está en `monpc/app/manual.js`.
- **El código de un poder va encerrado** (`caja.html`): solo dibuja. No tiene internet, cámara, archivos ni los datos de la app, y si falla o se traba se apaga.
- **Guardar todo en un archivo / Abrir archivo**: exporta e importa poderes y sets. Importar nunca borra lo que ya hay. Los poderes viven solo en el teléfono: si se desinstala la app, se recuperan con ese archivo.
- **Sets**: «set Poderes de fuego» deja activos solo los suyos; los demás avisan que no están en el set. «Todos los poderes» lo quita. «Basta» apaga el poder y «cierra poderes» sale.
- **Holograma con la mano**: en un holograma, el botón «Con la mano». Pellizcar en el aire lo gira y con dos manos se acerca.
- La mano se sigue dentro del equipo con MediaPipe; la imagen de la cámara no se guarda ni se envía. Sin cámara, el poder se mueve con el dedo.
- El código es compartido con la app de compu: `monpc/app` (`powers.js` motor, `estudio.js` pantalla, `mano.js` manos).

## Mon IA para Windows (`monpc/`)

App de Electron con el mismo motor de hologramas y poderes que el teléfono. Se queda junto al reloj; «Hey Mon», «Mon IA», «Jarvis» o Ctrl+Alt+M la llaman.

- **Sin gastar IA**: abrir y cerrar apps, buscar en YouTube, Google, Netflix, Spotify…, volumen, música, captura, minimizar, bloquear, suspender, hora, cuentas, temporizadores, hologramas listos, mapas, rutas y poderes. Apagar, reiniciar y suspender piden un «sí».
- **Con la cuenta vinculada**: conversar, hologramas y poderes inventados. La IA solo puede pedir acciones de la lista `SAFE` de `app/orders.js`; nunca apagar, cerrar ni bloquear.
- **La cámara es opcional**: se apaga en Ajustes o en la pantalla de poderes. Sin ella, el mouse hace de mano (mantener el clic es cerrar el puño y soltarlo, abrirla) y los hologramas de objetos salen de fotos guardadas.
- **Oído**: Vosk dentro de la compu. Medido con las mismas grabaciones del teléfono: 37 de 39 llamadas y 3 falsas de 228 frases parecidas.
- **Seguridad**: los programas de PowerShell son fijos y lo dicho llega solo como dato; solo se abren páginas https; la sesión se guarda cifrada con Windows (`safeStorage`).
- **Construir**: `npm ci && node modelo.cjs && npx electron-builder --win nsis`. GitHub lo construye, lo abre con `--prueba` en Windows y deja `mon-pc-windows`. El instalador no lleva firma de editor, así que Windows avisa la primera vez.

## Nombre propio y palabras que el oído no conoce

El reconocedor (Vosk) solo oye palabras de su diccionario y cambia en silencio las que le faltan: «antigravedad» salía como «enredadera» o «jarabe». `monpc/app/sonido.js` y `core/Sound.kt` (el mismo algoritmo) escriben cada palabra nueva con otras que sí conoce y suenan igual («anti gravedad»), con la lista `monpc/app/voces.txt`, sacada del modelo `vosk-model-small-es-0.42`. Si se cambia el modelo hay que volver a sacarla.

- Las palabras clave de los poderes pasan por ahí, también las que inventa la persona.
- El nombre propio se pone en la app o diciendo «te llamas Nova». «Hey Mon» y «Jarvis» siguen valiendo. El nombre a secas solo despierta si se dice solo o antes de una orden.
- Medido con siete nombres y cuatro voces grabadas: 100 de 112 llamadas oídas y 12 falsas de 966 frases trampa.

## Seguridad
- El historial y los recuerdos viven solo en el teléfono. Con cada pregunta la IA recibe los recuerdos y las últimas 6 vueltas de conversación. No se guardan contraseñas ni tarjetas.
- El modo activo pasa a texto lo que oye dentro del teléfono y descarta lo que no es para él. Se apaga al reiniciar la app y la notificación avisa de que está puesto.
- La frase se reconoce dentro del teléfono (Vosk) y ese audio se descarta. Lo que se dice después lo transcribe el dictado de Google o, si no está, el del teléfono.
- El teléfono, no la IA, decide cuándo pedir un «sí»: enviar, llamar, comprar, pagar, borrar, instalar, aceptar permisos, botones sin nombre y todo en bancos o ajustes (`core/Agent.kt`, `Risk`). Un «no», una duda o el silencio no hacen nada.
- El texto de otras apps se trata como datos, nunca como órdenes. Las contraseñas no se leen ni se escriben.
- Con el teléfono bloqueado solo funcionan la tele y lo que no abre ni muestra nada personal.
- La tele usa un certificado propio: se guarda su huella al conectarla y no se acepta otra.

## Límites
- Teles Samsung de 2016 en adelante y de 2011 a 2013. Las de 2014 y 2015 cifran el control y no se pueden manejar. Encenderla por wifi depende del modelo y de activar Ajustes → General → Red → Configuración avanzada → Encender con el móvil. Si el teléfono tiene emisor infrarrojo, se usa como respaldo apuntando a la tele.
- No programa cosas para más tarde, salvo alarmas y temporizadores.
- Si no es la app de asistente digital, Android le quita el micrófono en segundo plano.
- Algunas apps, sobre todo bancos, no dejan ver su pantalla.

## Construir y publicar
- Pruebas: `gradle -p android-mon testDebugUnitTest`. La medición con audio real pide `MON_AUDIO`, `MON_MODELO` y la librería de Vosk (`WakeSpotterTest`): con voces sintéticas, 83 de 90 llamadas oídas y 1 falsa en 550 frases; lejos, 77 de 90 y 9 falsas; con otra voz de fondo, 69 de 90.
- La firma no está en el repositorio. `apps.yml` publica el APK desde `main` solo si existen los secretos `MON_KEYSTORE_B64` y `MON_KEYSTORE_PASSWORD`. Si se pierde la firma, habrá que desinstalar para actualizar.
