# Mon IA en Arduino

El apartado **Arduino** tiene tres secciones:

1. **Programar**: lo que ya existía (ejemplos, asistente IA, editor, compilar y subir con MonLocal, monitor serial).
2. **Mon IA Agente**: elige placa y piezas, y Mon IA arma la lista de materiales, las conexiones pin por pin, los pasos y el código.
3. **Taller**: calculadoras (resistencia para LED, divisor de voltaje, batería, colores de resistencias) y el Detective de fallas.

## Arquitectura del agente

Una placa Arduino no puede correr un modelo de IA (un UNO tiene 2 KB de RAM). La placa:

- lee sus sensores y lo que le escriben,
- llama a `POST /api/deviceAI` (placas con WiFi: ESP32, ESP8266, UNO R4 WiFi) o al **Puente USB** de la página (UNO, Nano o Mega por cable, Chrome o Edge en una computadora),
- recibe texto y acciones `@nombre valor`, y ejecuta solo las que declaró (`luz`, `rele`, `servo`, `pitido`). El servidor revisa nombre y rango.
- Sin conexión, entiende comandos básicos (`enciende luz`, `servo 90`, `sensores`).

### `POST /api/deviceAI`

Cuerpo JSON (sin `data`): `{ "key", "text", "sensors", "goal", "actions", "max", "ascii" }`. La clave también puede ir en la cabecera `X-Mon-Key`.
Con `Accept: text/plain` responde texto simple: primero el texto y luego una línea `@nombre valor` por acción. Los errores empiezan con `ERROR:`.

- Claves `mond_…`: se guardan como huella SHA-256 (colección `aiDevices`, solo servidor). Se muestran una vez; «Clave nueva» las cambia.
- Cada respuesta cuenta como un mensaje del plan del dueño, con tope diario por placa (`deviceAiUsage`).
- El servidor recuerda los últimos turnos de cada placa («Olvidar conversación» los borra).
- El Puente USB y «Probar» llaman con la sesión del dueño y el `id` de la placa, sin clave.
