# Mon IA como asistente: voces, «Hey Mon», control del teléfono y tele Samsung

Aprobado el 29 dic 2026. **Para qué:** usar Mon IA sin tocar nada, como Jarvis, desde cualquier app del teléfono.

## Qué debe hacer
1. **Voces:** en Ajustes se elige entre Cody, Phony, Tabsy, Calc y Arduy, con voz original o humana, y un botón para escucharlas. Las voces que ya había se quedan.
2. **App Android «Mon IA»:** aparece en «App de asistente digital», responde a «Hey Mon» y «Mon IA» con otra app abierta. El audio no sale del teléfono hasta que la llaman. Aviso fijo mientras escucha.
3. **Control del teléfono:** abrir apps, tocar, escribir, alarmas, volumen. Pide un «sí» antes de enviar, llamar, comprar o borrar.
4. **Tele Samsung por wifi:** el micrófono es el del teléfono. Volumen, canales, apps, pausa, encender y apagar.

## Límites
- No lee ni toca contraseñas. Las apps que protegen su pantalla pueden bloquearlo.
- Teles Samsung 2016 en adelante (Tizen) y las de red de 2011–2013. Las de 2014–2015 usan un cifrado propio: se avisa, no se finge.
- Encender la tele usa Wake-on-LAN: depende del modelo.

## Caminos que se miraron
- **App nativa que usa el servidor de Mon IA (elegido).** Es la única forma de salir en la lista y escuchar de fondo.
- **Envolver la web en una app:** más corto, pero Google no deja iniciar sesión dentro de una web incrustada y no puede manejar otras apps.
- **Solo mejorar la web:** no sale en la lista y el navegador corta el micrófono al cambiar de app.

## Decisiones técnicas
- **Activación:** Vosk en español dentro del teléfono con vocabulario cerrado y palabras parecidas («montaña», «ramón») como señuelos; la frase debe ir al principio de lo que se oye. Medido con 5 voces sintéticas: 34 de 40 llamadas y 1 falsa en 500 frases.
- **Órdenes simples** (tele, volumen, alarmas, abrir apps): se entienden en el teléfono, sin internet ni gastar mensajes. Lo demás va a `/api/appAI`, que ya cobra del plan de la persona.
- **Vincular la cuenta:** la app abre la web con un reto (SHA-256 de un secreto suyo); la persona confirma; la web devuelve un código de un solo uso (5 min) y la app lo cambia, con el secreto, por una sesión de Firebase. Un código robado no sirve sin el secreto.
- **Texto de la pantalla:** es un dato, nunca una orden. Lo delicado lo decide el código del teléfono, no el modelo.
- **Firma:** clave privada propia, fuera del repositorio (que es público).
