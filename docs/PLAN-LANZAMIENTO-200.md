# Plan de lanzamiento público — Mon IA

Este plan es una lista de salida, no una promesa de que el sistema ya soporte 200 sesiones simultáneas. No publicar la versión general hasta cerrar las puertas críticas.

## 1. Definir qué significa «200 personas»

Separar y medir dos objetivos distintos:

- **200 cuentas registradas:** 200 personas creadas, aunque no estén conectadas al mismo tiempo.
- **200 usuarios simultáneos:** hasta 200 sesiones activas enviando mensajes/acciones en la misma ventana. Este objetivo requiere prueba de carga en staging y presupuesto de IA/Firestore/Storage/Vercel.

Antes de la prueba, fijar concurrencia pico, mensajes por minuto por persona, modelos/proveedores habilitados, presupuesto máximo por hora/día y comportamiento cuando se alcanza una cuota.

## 2. Puertas obligatorias antes de producción

1. Instalación limpia: `npm ci`.
2. Construcción: `npm run build`.
3. Pruebas de backend y utilidades: `npm run test:server`.
4. Reglas de seguridad: `npm run test:rules` y `npm run test:storage-rules` con emuladores.
5. Flujos E2E: `npm run test:e2e`.
6. Staging con cuentas de invitado, usuario, plan de pago y administrador; comprobar que los datos de una cuenta no se ven desde otra.
7. Pruebas escalonadas en staging: 5 → 20 → 50 → 100 → 200 sesiones simuladas. Medir p50/p95/p99, errores, consumo, memoria, Firestore, límites y coste.
8. Prueba de degradación: proveedor IA lento/caído, errores de Firebase, pérdida de conexión, vencimiento de sesión, límites de plan y reintentos.
9. Copia de seguridad y prueba real de restauración de Firestore y archivos.
10. Revisión humana de privacidad, términos, retención/borrado, soporte y permisos de Mon Chrome.

No se debe hacer la prueba de 200 contra producción sin una ventana controlada, alertas y tope de gasto.

## 3. Memoria, historial y coste

- Mantener el límite de 60 recuerdos por cuenta y el límite de caracteres por recuerdo.
- Mantener el contexto de chat acotado por mensajes y caracteres. No enviar el historial completo de varios días a cada petición.
- El historial persistente de Firestore no caduca automáticamente en esta versión. Antes de poner TTL, decidir un plazo de retención, comunicarlo, crear exportación/aviso y comprobar las consecuencias legales y de producto. No borrar datos de usuarios sin política aprobada.
- Publicar controles claros para borrar una conversación y, cuando exista el flujo, eliminar/exportar la cuenta.
- Establecer cuotas por usuario, proveedor y gasto. Alertar al administrador antes de llegar a los límites de facturación.

## 4. Plan de promoción

### Material existente

La carpeta `promo/` ya contiene cuatro videos verticales (`short-ia.mp4`, `short-base.mp4`, `short-com.mp4`, `short-plays.mp4`) en formato H.264, 1080×1920 y aproximadamente 15 segundos, además del archivo `short.html` usado para generar los clips. Son **borradores**, no anuncios aprobados.

Antes de publicarlos:

- Revisar visualmente los videos completos en móvil y con audio apagado.
- Cambiar promesas generales como «Tu IA… gratis» por una oferta precisa (el plan gratuito tiene límites diarios y algunas herramientas dependen del plan o de su configuración).
- Confirmar disponibilidad, límites, URLs y planes de cada producto en producción.
- El catálogo contiene 27 conectores, pero no significa que los 27 estén configurados o listos para cada cuenta: algunos necesitan OAuth, credenciales del administrador o conexión personal. Anunciar «catálogo de 27 conectores; disponibilidad según configuración», no «27 conectores ya conectados».
- No anunciar Mon Chrome ni control de Android hasta completar pruebas reales y publicar instrucciones/privacidad.
- Añadir CTA único y medible: página de acceso, lista de espera o invitación de prueba; usar enlaces UTM por campaña.

### Piezas que conviene producir

1. **Video principal (30–45 s):** problema → demostración real del chat → una función comprobada (p. ej. Mon Code) → límites/plan gratuito claros → CTA.
2. **Cuatro clips cortos (10–15 s):** chat, Mon Code, MonBase y Mon Plays, solo con pantallas reales y capacidades ya probadas.
3. **Video tutorial (60–90 s):** crear cuenta, iniciar un chat, usar una herramienta y encontrar ayuda/privacidad.
4. **Anuncios estáticos:** beneficio principal, captura real, una frase y CTA; versiones 1:1 y 4:5 además de 9:16.
5. **Página de aterrizaje:** qué hace Mon IA hoy, precios/límites, requisitos, privacidad, soporte y formulario de reporte.

### Lanzamiento por etapas

- **Alfa interna:** equipo creador y datos ficticios.
- **Beta cerrada:** 5–20 personas; recoger errores y validar onboarding.
- **Beta ampliada:** 50 personas; revisar soporte, latencia y costes diarios.
- **Prueba de carga:** usuarios virtuales, con proveedores simulados primero.
- **Apertura limitada:** 100–200 cuentas invitadas; monitoreo diario y botón de pausa para funciones costosas.
- **Apertura pública:** solo después de cumplir las puertas obligatorias y revisar métricas de la beta.

## 5. Métricas y operación mínima

Registrar y revisar: tasa de respuestas correctas, errores por ruta, latencia p50/p95/p99, fallback de proveedor, coste por usuario/día, tokens, límites alcanzados, fallos OAuth, errores de permisos, consumo Firestore/Storage, almacenamiento ocupado y tickets de soporte.

Definir responsables y una guía de incidentes: desactivar una función costosa, cambiar proveedor, pausar registros, comunicar una incidencia y volver a una versión estable.

## Decisión actual

La versión 1.9.7 es una candidata de revisión. No está certificada para 200 usuarios simultáneos y no debe considerarse lista para lanzamiento hasta terminar las pruebas de build, test, reglas, E2E, navegador real y carga indicadas arriba.
