# Revisión preproducción — Mon IA 1.9.11

**Resultado:** candidata endurecida para pruebas de staging; **no certificada para producción pública ni para 200 usuarios simultáneos**.

## Corrección adicional de Mon Pulse

- Cambiado el modelo principal de búsqueda a `gemini-3.8-flash` y respaldo a `gemini-3.5-flash-lite`, ambos documentados por Google para Google Search grounding. Las configuraciones heredadas con Gemini 2.0/2.5 se normalizan automáticamente.
- Si falta `GEMINI_API_KEY`, la interfaz indica que la clave debe configurarse en Proveedores IA o en secretos del servidor; nunca en `VITE_*` ni en `.env.production`.
- Los errores de permiso, cuota, proveedor y modelo se separan para facilitar el diagnóstico.
- Si una llamada falla antes de que Google la acepte, se revierte la reserva de la cuota global de búsqueda.
- Mon Pulse ofrece un botón de reintento cuando la clase de error lo permite.
- Se añadieron pruebas unitarias para los helpers de búsqueda y parsing de fuentes.

## Cambios incorporados en esta revisión

- Mon Chrome 1.0.2 ya no registra `bridge.js` estáticamente en todos los sitios. El service worker registra el puente solo en el origen de Mon IA confirmado desde el popup.
- Mon Chrome oculta parámetros de consulta que suelen contener tokens, códigos, claves o credenciales cuando devuelve URLs a la interfaz.
- Mon Chrome exige el token de sesión para consultar estado y detiene la sesión si la pestaña objetivo navega a otro origen.
- Se mantienen los límites de duración y acciones, selección explícita de pestaña y atajo de parada.
- La interfaz describe con más precisión los modos: el chat coordina Monlearns y conectores disponibles, pero no afirma que puede ejecutar módulos locales no conectados.
- Se añadieron pruebas de regresión de Mon Chrome y una prueba de reglas para impedir lecturas/escrituras cliente de la memoria privada por proyecto.
- `.env.production` se conserva exactamente como en el ZIP original 1.9.5. Contiene seis variables públicas de configuración Firebase con prefijo `VITE_FIREBASE_`; no se modificó ni se muestran sus valores en este informe.

## Verificaciones ejecutadas en este entorno

| Verificación | Resultado | Alcance |
|---|---:|---|
| Pruebas Node de MonLocal + Mon Chrome | 12/12 aprobadas | Pruebas unitarias aisladas; no sustituyen pruebas de escritorio/navegador reales. |
| Transpilación sintáctica TS/TSX | Archivos modificados, 0 errores de sintaxis | No equivale a `tsc --noEmit`, chequeo de tipos ni build. |
| Helpers puros de búsqueda | 5/5 aprobados | Transpilados con TypeScript global y probados con Node; no sustituye el conjunto completo de Vitest. |
| Sintaxis JavaScript | 11 archivos, 0 errores | Archivos JS/CJS inspeccionados. |
| Reglas puras de modos/memoria | 7/7 aserciones aprobadas | Pruebas directas de las funciones puras. |
| JSON de configuración | Válido | `package.json`, `package-lock.json`, `monchrome/manifest.json`, `firebase.json`, `firestore.indexes.json`, `vercel.json`. |
| Integridad ZIP | Debe verificarse tras generación | La entrega final se valida con `ZipFile.testzip()`. |
| `.env.production` | Coincidencia exacta con 1.9.5 | SHA-256 interno comprobado; los valores no se publican en el informe. |

## Bloqueos que impiden declarar producción lista

1. `npm ci` no terminó en este entorno: la ejecución con caché expiró y la ejecución offline informó un paquete no disponible en caché. Por ello **no se ejecutó con éxito** `npm run build`, ni se completó el chequeo de tipos del proyecto.
2. No se ejecutaron `npm run test:server`, `npm run test:rules`, `npm run test:storage-rules` ni `npm run test:e2e` con dependencias y emuladores instalados.
3. No se realizó una prueba manual completa en Chrome real con la URL de producción, perfiles independientes y varios equipos.
4. Mon Chrome requiere permisos `host_permissions` amplios para operar en la pestaña elegida. La extensión no está aprobada ni publicada en Chrome Web Store; falta política pública de privacidad y completar declaraciones/justificación de datos y permisos.
5. MonLocal ejecuta comandos con los permisos del usuario de Windows/macOS/Linux. Tiene validaciones, autorización y límites, pero **no es una caja de arena del sistema operativo**. No permitir acceso remoto a esta API ni instalarlo en equipos compartidos sin controles adicionales.
6. No se ejecutó prueba de carga (200 usuarios simultáneos), medición de cuotas/costos, ni prueba de recuperación ante fallos del proveedor, Firebase o Vercel.
7. Mon Agent integrado al chat ofrece modos, Monlearns, conectores disponibles y memoria de proyecto; todavía no es un agente universal que pueda ejecutar automáticamente todas las operaciones de Mon Code, Mon Flow, Mon Chrome y MonLocal desde una sola llamada.
8. La aplicación móvil sigue siendo la experiencia web/PWA adaptable; no hay APK Android ni app iOS nativa validada en esta entrega.

## Pasos obligatorios antes de producción

Desde una máquina de desarrollo limpia con Node 22 y acceso a npm:

```powershell
npm ci
npm run build
npm run test:server
npm run test:rules
npm run test:storage-rules
npm run test:e2e
npm run test:terminal
npm run test:chrome
```

Después:

- Revisar y aplicar las reglas Firestore/Storage en emuladores antes de cualquier despliegue.
- Desplegar primero a un entorno Preview/Staging, nunca directamente a todos los usuarios.
- Probar alta/inicio/cierre de sesión, recuperación de contraseña, subida/lectura/borrado de archivos, conversaciones, memoria, planes/cuotas, pagos (si aplica), modos y conectores.
- Comprobar CORS y autenticación entre Mon IA y MonLocal; no exponer MonLocal a internet.
- Ejecutar carga progresiva (5, 20, 50, 100, 200 usuarios), con concurrencia y duración documentadas; observar latencia, errores, RAM, CPU, Firestore, límites de proveedor y costo por usuario.
- Publicar Mon Chrome por separado en Chrome Web Store y esperar aprobación antes de distribuir el botón “Añadir a Chrome”.
- Revisar política de privacidad, retención/borrado/exportación de datos y soporte.

## Recomendación

Se puede usar el ZIP como candidata de pruebas en una rama/entorno Preview. No se debe anunciar como estable ni abrir el registro público de 200+ usuarios hasta completar los bloqueos anteriores.
