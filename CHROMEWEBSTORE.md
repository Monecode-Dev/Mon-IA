# Mon Chrome — ficha de publicación Chrome Web Store

**Producto:** Mon Chrome · Mon IA  
**Versión de manifiesto:** 1.0.2  
**Manifiesto:** Manifest V3  
**Propósito único:** permitir que una persona conecte Mon IA con una pestaña web elegida para que el asistente pueda observar su contenido visible y ejecutar acciones de navegación aprobadas por la persona.

## Descripción propuesta para la tienda

Mon Chrome conecta el chat de Mon IA con una pestaña de Google Chrome que el usuario selecciona. Permite enviar a Mon IA una captura y contexto visible de esa pestaña y ejecutar acciones de clic, escritura y desplazamiento bajo una sesión temporal, con confirmaciones y un atajo para detener el control.

La extensión no es un asistente autónomo independiente ni controla todo el sistema operativo. No controla pestañas internas de Chrome ni archivos locales.

## Permisos y justificación

| Permiso | Por qué se necesita |
|---|---|
| `tabs` | Consultar la pestaña activa, enumerar las pestañas entre las que el usuario elige el objetivo y validar que Mon IA no se controle a sí misma. |
| `scripting` | Ejecutar las funciones de inspección y acciones sobre la pestaña elegida. |
| `storage` | Guardar localmente el origen exacto vinculado, el estado de sesión y la configuración de la extensión. |
| `alarms` | Expirar y limpiar sesiones temporales de control. |
| `host_permissions` `http://*/*`, `https://*/*` | Usar `scripting` para inspeccionar y operar la pestaña web que la persona selecciona. Es un permiso amplio y debe justificarse de forma destacada en la ficha de la tienda; no permite páginas internas `chrome://` ni `file://`. |
| Registro dinámico de `bridge.js` | El puente se registra únicamente para el origen exacto de Mon IA confirmado desde el popup. No se inyecta en las páginas objetivo; esas páginas se inspeccionan bajo demanda mediante `scripting`. |

## Datos tratados

- URL/origen de pestañas consultadas para permitir que el usuario seleccione una pestaña de destino y vincule el origen de Mon IA.
- Texto visible de la página y etiquetas de controles para describir el contenido y validar las acciones.
- Capturas de la pestaña objetivo que el usuario selecciona durante una sesión activa.
- Instrucciones y acciones de control (clic, escritura y desplazamiento) emitidas desde Mon IA.
- Estado técnico de la sesión (IDs de pestaña, token temporal, hora de expiración y límites).

El contenido de página y las capturas pueden contener información personal o sensible. Se debe mostrar este hecho a la persona antes de activar el control y describir en la política de privacidad qué datos se procesan, a qué servicios se transmiten, con qué finalidad, durante cuánto tiempo se conservan y cómo se eliminan. No declarar “no se recopilan datos” si el contenido/capturas se envían a Mon IA o a sus proveedores para generar respuestas.

## Comportamiento de privacidad y seguridad

- La vinculación del origen de Mon IA se confirma desde el popup de la propia extensión; una página web no puede autoautorizarse. El puente de comunicación se inyecta únicamente en ese origen exacto.
- Solo se controla la pestaña que el usuario selecciona y se inicia en una sesión temporal.
- La sesión tiene caducidad, límite de acciones y atajo de emergencia `Ctrl+Shift+Y`.
- Mon Chrome excluye el origen de Mon IA como pestaña objetivo.
- Las acciones de envío, compra, pago, autenticación, carga de archivos y otras acciones sensibles deben permanecer bloqueadas o exigir intervención explícita. El bloqueo se apoya en el tipo/atributos del elemento y en texto visible; no es infalible frente a páginas engañosas, así que la persona debe revisar siempre la pestaña antes de aprobar una acción.
- No vender, usar para publicidad ni compartir el contenido de las páginas para fines distintos a prestar la función solicitada.

## Tareas obligatorias antes de enviar a revisión

1. Publicar una política de privacidad pública y accesible que detalle captura/lectura de página, transferencias al servicio Mon IA y proveedores de IA, conservación, eliminación, soporte y contacto.
2. Completar todos los campos de privacidad del Developer Dashboard con las categorías de datos reales; no marcar “no recopila datos” sin auditar el flujo extremo a extremo.
3. Justificar de forma clara `tabs`, `scripting`, `storage`, `alarms` y el acceso amplio a `http(s)`.
4. Añadir capturas reales de la extensión, icono promocional, descripción breve/larga, idioma y URL oficial de soporte.
5. Probar instalación limpia, vinculación, rechazo/cancelación de permisos, cambio de sitio vinculado, cierre de Chrome, expiración, parada de emergencia, varias instalaciones simultáneas y aislamiento entre usuarios.
6. Revisar las políticas y el estado de revisión vigentes en Chrome Web Store antes de enviar.

## Distribución multiusuario

Cada instalación almacena su origen vinculado y su sesión en el perfil local del navegador. Distintos usuarios en equipos/perfiles separados pueden utilizar la extensión simultáneamente. Esta extensión mantiene una única sesión activa de control por perfil de Chrome; no habilita dos controles independientes a la vez dentro del mismo perfil.

## Estado de esta versión

Este archivo y el ZIP de extensión preparan el material técnico de la candidata 1.0.2. La extensión **no está publicada ni aprobada** por Chrome Web Store. La primera publicación requiere el Developer Dashboard, la ficha y declaraciones de privacidad, y revisión de Google.
