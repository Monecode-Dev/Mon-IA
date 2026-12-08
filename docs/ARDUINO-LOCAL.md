# Arduino Local

## Placa objetivo

La placa predeterminada es Arduino UNO R3 (`arduino:avr:uno`). El selector también contempla otras placas con FQBN conocidos; selecciona únicamente la que tengas físicamente.

## Preparación

1. Instala Arduino IDE desde https://www.arduino.cc/en/software/ si lo necesitas.
2. Abre MonLocal Desktop y entra a Arduino Local.
3. Comprueba Arduino CLI. En Windows x64, MonLocal puede descargar Arduino CLI 1.6.0 desde el release oficial de Arduino y comparar SHA-256 antes de instalarlo en su directorio privado. La versión está fijada deliberadamente, no se actualiza silenciosamente a una versión no auditada.
4. Instala `arduino:avr` para UNO R3.
5. Instala la biblioteca `Servo` desde el botón del ejemplo de servomotor si ese sketch se usa.
6. Conecta la placa con un cable USB de datos. Un cable solo de carga no permite detectar puertos.

## Editor

El editor usa CodeMirror 6, con numeración de líneas y resaltado C/C++ básico para `.ino`. Abre y guarda archivos individuales `.ino`; no hay todavía un gestor de carpetas multiproyecto ni formateador Arduino integrado. Los diagnósticos de compilación vienen de Arduino CLI, no de un linter C++ local.

## Compilar y cargar

- **Solo compilar** crea un sketch temporal, ejecuta `arduino-cli compile --fqbn ...` y elimina el directorio temporal.
- **Compilar y cargar** compila primero, exige confirmación, valida el FQBN y puerto y luego ejecuta `arduino-cli upload`.
- Los mensajes stdout/stderr reales se muestran en la interfaz.
- Sin puerto detectado no se permite cargar.
- No se afirma que una carga haya sido exitosa sin respuesta satisfactoria de Arduino CLI.

## Monitor serial

Usa `arduino-cli monitor --port ... --config baudrate=...`. Las velocidades permitidas son una lista limitada. El monitor transmite/recibe texto y permite limpiar la salida. No puede probarse sin un puerto físico.

## Ejemplos incluidos

- Blink (LED integrado).
- LED externo con resistencia.
- Botón con `INPUT_PULLUP`.
- Potenciómetro por A0.
- Comunicación serial.
- LDR con divisor de voltaje.
- Servomotor con biblioteca Servo.
- Motor DC a través de un driver externo.

Los ejemplos explican materiales y conexiones. Para servos y motores se advierte usar fuente/controlador adecuado, masa común cuando corresponda y no alimentar motores directamente desde pines de E/S.

## Asistente IA

El asistente usa el modo seleccionado en Configuración:
- Nube: el proveedor configurado.
- Local Computadora: el modelo local instalado.
- Local Teléfono/Arduino como modo de IA no se consideran motores disponibles; se muestra un mensaje y no se hace fallback.

El asistente recibe la placa, la solicitud y el código actual. Su respuesta debe revisarse. Si incluye un bloque de código, el usuario debe confirmar antes de reemplazar el editor. La IA no puede ejecutar comandos ni cargar sketches.

## Pruebas pendientes

No hay prueba física de conexión, puerto COM, compilación con el core instalado en Windows, carga ni monitor serial porque esta entrega no tiene la Arduino UNO R3 conectada. El smoke test solo prueba la capa HTTP y las protecciones del puente, no la placa.
