# Lista de salida a producción — Mon IA 1.9.9

**Estado: candidata de integración, no certificada para producción.** No publicar como versión general hasta cerrar los bloqueos de abajo.

## Cambios incluidos en la candidata

- Selector de modos dentro del chat normal; no se crea apartado Mon Agent.
- Modo `app`, `tools` y `auto` enviado y normalizado en servidor.
- `tools`/`auto` pueden activar contexto de conectores autorizados; `auto` reutiliza Smart Router Monlearn existente.
- Memoria de proyecto explícita (40 recuerdos x 280 caracteres), separada de memoria personal y con filtro básico de secretos.
- Contexto de proyecto vinculado al propietario de la cuenta.
- Consultas de proyecto limitadas al campo `name` para no descargar mapas grandes de archivos en cada mensaje.
- Reutilización del historial de Mon Code (hasta 20 snapshots ya existente), Monlearns, Espacios y Mon Co-op.
- Ajustes de seguridad y pruebas de comandos destructivos de MonLocal.
- Se conserva `.env.production` del proyecto original, con sus seis variables públicas `VITE_FIREBASE_*`.

## Bloqueos antes del despliegue público

1. Ejecutar `npm ci` completo y `npm run build` en Windows/Linux limpio; revisar errores TypeScript, servidor y Vite.
2. Ejecutar `npm run test:server`, `npm run test:rules`, `npm run test:storage-rules`, `npm run test:e2e` y `npm run test:terminal`.
3. Confirmar que `firestore.rules` desplegadas coinciden con las reglas verificadas del repositorio.
4. Probar autenticación, logout/cambio de cuenta y aislamiento de proyectos/memorias con dos cuentas distintas.
5. Probar PWA en Android/iOS y escritorio; comprobar modo offline, navegación, teclado, lector de pantalla y pantallas estrechas.
6. Probar MonLocal en Windows real; comprobar aprobación nativa, cancelación, detención y recuperación después de reinicio.
7. Probar Mon Chrome en instalaciones limpias de varios equipos, parada de emergencia, permisos, reconexión y privacidad.
8. Ejecutar pruebas de carga con 5/20/50/100/200 usuarios concurrentes, mezcla de mensajes, conexiones, adjuntos y límites de proveedor; medir p95, errores, latencia, memoria, Firestore y coste.
9. Configurar alertas, presupuestos, rate limits distribuidos y procedimientos de incidente/rollback. Los límites por instancia serverless no bastan para afirmar capacidad de 200 concurrentes.
10. Verificar política de privacidad, retención, borrado/exportación de datos, soporte y consentimiento de telemetría.

## No incluido / no certificado

- No hay runtime de agente universal para llamadas directas a Mon Code, MonLocal, Mon Chrome, Mon Flow o Espacios desde cualquier turno del chat.
- Mon Chrome no está publicado en Chrome Web Store; la publicación requiere paquete, ficha, política de privacidad, declaración de permisos y revisión.
- `android/README.md` describe instalación PWA. No es una app nativa Android/iOS lista para App Store/Google Play.
- No se han completado pruebas de concurrencia real de 200 usuarios ni una compilación integral en este entorno por falta de dependencias npm instaladas.

## Publicación segura

- Mantener la rama de producción intacta.
- Probar primero en una rama y proyecto Firebase de staging.
- Mantener `.env.production` solo con los valores públicos Firebase existentes, tal como pide el proyecto. Nunca agregar claves privadas de Gemini, tokens de conectores ni Firebase Admin.
- Antes de fusionar, confirmar `npm ci`, builds, reglas y pruebas en CI.
- Publicar Vercel y revisar la URL real, logs y métricas antes de invitar al primer grupo.
