# Revisión previa al lanzamiento — Mon IA 1.9.7

Fecha de revisión: 15 de diciembre de 2026.

## Alcance

Se comparó el ZIP 1.9.5 adjunto con el ZIP 1.9.6 candidato revisado para publicar como 1.9.7. Se revisaron los cambios introducidos para Mon Chrome, la configuración de publicación, memoria, contexto del chat, controles básicos de API y reglas de acceso. No se publicó nada en GitHub ni en Vercel.

## Correcciones aplicadas en esta revisión

1. Se eliminó `.env.production` del proyecto y del paquete candidato. `.gitignore` vuelve a ignorar todos los `.env.*`, excepto `.env.example`. La configuración de producción debe estar en Vercel → Settings → Environment Variables.
2. Mon Chrome ahora comprueba el texto y atributos reales del elemento al que va a hacer clic. Si detecta acciones sensibles sin la marca de aprobación humana emitida por el botón **Aprobar**, bloquea el clic en modo autónomo.
3. Se documentó esta segunda comprobación en las instrucciones de Mon Chrome.
4. Se acotaron las cachés de cuentas administradoras y claves públicas de sitios (caducidad y máximo de entradas) para evitar que una instancia cálida acumule claves sin límite.
5. Se corrigió la memoria: cuando los 60 espacios pertenecen a la persona, Mon ya no elimina recuerdos manuales para añadir uno propio. Se añadió `server/memory.test.ts` con pruebas de límites, duplicados y conservación.

## Hallazgos importantes

- Memoria persistente: máximo de 60 recuerdos por cuenta, 220 caracteres por recuerdo. El contexto de memoria inyecta como máximo los últimos 40 recuerdos. Cuando los 60 espacios son manuales, Mon descarta sus nuevos recuerdos automáticos en vez de borrar recuerdos de la persona.
- Contexto conversacional: cada respuesta lee como máximo los 30 mensajes más recientes y aplica un presupuesto de 24 000 caracteres al historial recuperado. La IA no vuelve a cargar todos los días de chat en cada solicitud.
- Conservación: los mensajes de nube permanecen en Firestore hasta que la persona borra la conversación o se defina una política de retención. No se encontró una tarea automática de caducidad de conversaciones.
- Reglas: el navegador puede leer sus propias conversaciones; las escrituras de mensajes y cambios de memoria pasan por funciones del servidor. Las reglas visibles también incluyen controles separados para el propietario y la administración.
- API: existe un freno por IP en memoria de cada instancia de Vercel y existen cuotas por usuario/proveedor en el backend. El freno de IP no es un rate limiter distribuido y no basta para certificar resistencia a abuso entre varias instancias. Las cachés dinámicas revisadas tienen límites y/o TTL tras este cambio, aunque deben vigilarse en carga real.
- La extensión necesita permisos amplios de Chrome para páginas HTTP/HTTPS. Capturas y texto visible de la pestaña elegida se envían a Mon IA. No instalar/distribuir la extensión a usuarios finales hasta completar una revisión de privacidad, permisos y pruebas en Chrome real.

## Estado de verificación

- Sintaxis JavaScript de `monchrome/service-worker.js`, `bridge.js`, `options.js` y `popup.js`: comprobada con `node --check` tras los cambios.
- TypeScript aislado de `src/lib/divePointer.ts`, `src/lib/monChrome.ts` y `server/memory.ts`: comprobado con TypeScript global.
- Transpilación sintáctica de los archivos TypeScript/TSX modificados: comprobada.
- Pruebas aisladas de los límites de memoria y del analizador de acciones de Mon Chrome: correctas.
- JSON del manifiesto, `package.json` y `package-lock.json`: comprobación de integridad completada al empaquetar.
- El paquete no incluye `.env.production`, `.env.local` ni `node_modules`; sí conserva `.env.example`.
- Compilación TypeScript/Vite y Vitest: NO verificados en este entorno. `npm run build` falló antes porque faltaban directorios de tipos en `node_modules`; `npm ci` no terminó antes del tiempo de espera y el caché local de npm estaba vacío. Por ello no se declara el proyecto libre de errores.
- Pruebas Firestore/Storage Emulator, E2E, autenticación real, proveedores IA, flujo de pago/planes y 200 usuarios simultáneos: pendientes.

## Antes de abrir al público

1. En un entorno limpio con Node.js 22, ejecutar `npm ci`, `npm run build` y `npm run test:server`.
2. Ejecutar `npm run test:rules`, `npm run test:storage-rules` y `npm run test:e2e` con emuladores y datos de prueba.
3. Probar las rutas críticas con cuentas separadas: invitado, usuario autenticado, usuario con plan, administrador; confirmar que cada cuenta solo puede leer y modificar sus propios datos.
4. Hacer pruebas manuales de Chrome en una página de prueba: seleccionar pestaña, captura, clic inocuo, texto normal, scroll, rechazo de contraseña, rechazo de descarga, bloqueo de formulario, bloqueo sensible en modo autónomo, aprobación manual, expiración de sesión y atajo de parada.
5. Hacer carga escalonada en staging (por ejemplo 5, 20, 50, 100 y 200 usuarios virtuales) con IA simulada para separar capacidad de la app de los límites y costes de proveedores. Después hacer una prueba pequeña y controlada con proveedores reales. No ejecutar una carga contra producción sin ventana, límites de gasto y aprobación.
6. Configurar alertas de errores, latencia, consumo de Firestore/Storage, cuotas de proveedores, facturación y límites de Vercel. Definir una respuesta operativa ante caída de un proveedor.
7. Definir y publicar una política clara de retención de conversaciones, borrado de cuenta, privacidad, consentimiento de grabaciones/capturas y soporte. No activar borrado automático de chats hasta que el plazo esté aprobado y comunicado.
8. Validar accesibilidad, móvil, navegadores soportados, recuperación de sesión y copias de seguridad/restauración.

## Promoción y anuncios

Se inspeccionó la carpeta `promo/`: contiene cuatro clips verticales H.264 de 1080×1920 y unos 15 segundos (`short-ia`, `short-base`, `short-com`, `short-plays`) y la plantilla `short.html`. Se consideran borradores, no material listo para publicar. La plantilla incluye mensajes que deben revisarse: «Tu IA en español. Gratis» puede sugerir uso ilimitado, aunque el plan gratuito tiene cuotas; y «27 conectores» describe el catálogo, no que todos estén configurados o conectados para cada usuario. Corregir textos, planes, URL y CTA antes de exportar/publicar. No anunciar Mon Chrome ni control Android como funciones disponibles hasta terminar las pruebas reales. El plan completo está en `docs/PLAN-LANZAMIENTO-200.md`.

## Decisión

**No publicar todavía la versión candidata.** Primero deben pasar build, pruebas automatizadas, emuladores y pruebas de carga. Una lista de 200 usuarios registrados no equivale a 200 sesiones simultáneas; el objetivo de concurrencia y el presupuesto máximo deben quedar definidos antes del test.
