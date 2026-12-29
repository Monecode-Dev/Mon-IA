# Mon IA como asistente del teléfono

App de Android (`android-mon/`, Android 8 o más nuevo) que aparece en «App de asistente digital», despierta con «Hey Mon» o «Mon IA» y controla el teléfono y una tele Samsung.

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

## Seguridad
- La frase se reconoce dentro del teléfono (Vosk) y ese audio se descarta. Lo que se dice después lo transcribe el dictado de Google o, si no está, el del teléfono.
- El teléfono, no la IA, decide cuándo pedir un «sí»: enviar, llamar, comprar, pagar, borrar, instalar, aceptar permisos, botones sin nombre y todo en bancos o ajustes (`core/Agent.kt`, `Risk`). Un «no», una duda o el silencio no hacen nada.
- El texto de otras apps se trata como datos, nunca como órdenes. Las contraseñas no se leen ni se escriben.
- Con el teléfono bloqueado solo funcionan la tele y lo que no abre ni muestra nada personal.
- La tele usa un certificado propio: se guarda su huella al conectarla y no se acepta otra.

## Límites
- Teles Samsung de 2016 en adelante y de 2011 a 2013. Las de 2014 y 2015 cifran el control y no se pueden manejar. Encenderla depende del modelo.
- Algunas apps, sobre todo bancos, no dejan ver su pantalla.

## Construir y publicar
- Pruebas: `gradle -p android-mon testDebugUnitTest`. La medición con audio real pide `MON_AUDIO`, `MON_MODELO` y la librería de Vosk (`WakeSpotterTest`).
- La firma no está en el repositorio. `apps.yml` publica el APK desde `main` solo si existen los secretos `MON_KEYSTORE_B64` y `MON_KEYSTORE_PASSWORD`. Si se pierde la firma, habrá que desinstalar para actualizar.
