# Distribución de Mon Chrome para muchos usuarios

## Estado actual

Mon Chrome está incluido en Mon IA 1.9.10 como extensión Manifest V3 (manifiesto 1.0.2). El proyecto contiene el código fuente en `monchrome/`, pero la extensión **no está publicada todavía en Chrome Web Store**.

Hoy se instala para pruebas locales desde `chrome://extensions` → Modo de desarrollador → Cargar descomprimida, seleccionando la carpeta `monchrome/`. Esto es apropiado para desarrollo y pruebas internas, no para distribuir la extensión a 200 usuarios normales.

## ¿Puede funcionar para muchos usuarios a la vez?

Sí, si cada persona instala la misma extensión en su propio perfil de Chrome. La configuración del origen de Mon IA se guarda en `chrome.storage.local` de esa instalación y la sesión activa se guarda en `chrome.storage.session`; no se comparte una sesión de navegador global entre todas las personas ni se utiliza una sesión única de servidor para todos los usuarios.

Cada persona debe iniciar sesión en su propia cuenta de Mon IA. La extensión opera en el navegador local de esa persona y únicamente controla la pestaña que elige.

**Límite actual:** dentro de un mismo perfil de Chrome solo se mantiene una sesión activa de Mon Chrome a la vez. Si una persona abre dos pestañas de Mon IA en el mismo perfil, no puede iniciar dos controles simultáneos. Instalaciones/perfiles/ equipos distintos no comparten ese bloqueo.

La extensión está destinada a Google Chrome de escritorio. No se instala en Chrome Android, iOS, Firefox o Safari.

## Distribución recomendada para el lanzamiento

1. Mantener `monchrome/` dentro del repositorio de Mon IA.
2. Preparar la ficha oficial: nombre, descripción clara, icono, capturas reales, soporte y política de privacidad pública.
3. Revisar los permisos solicitados y explicar expresamente que la extensión puede leer el contenido visible y operar en la pestaña web que el usuario elige.
4. Registrar una cuenta de desarrollador de Chrome Web Store y activar la verificación en dos pasos de la cuenta.
5. Crear el ZIP de la extensión con `manifest.json` en la raíz del ZIP (no con una carpeta padre que lo contenga).
6. Subirlo al Chrome Developer Dashboard, completar Store listing, Privacy practices y Distribution, y enviarlo a revisión.
7. Para una beta cerrada se puede elegir visibilidad privada para probadores admitidos; para compartir mediante enlace se puede elegir no listado; para que cualquiera la encuentre, público. Todas estas opciones siguen las políticas y revisión de la tienda.
8. Una vez aprobada, compartir el enlace de Chrome Web Store. Cada persona pulsa “Añadir a Chrome”; Chrome administra las actualizaciones publicadas posteriormente.

La extensión no debe anunciarse como disponible en la tienda hasta que Chrome Web Store la haya aprobado y publicado.

## Permisos y privacidad que deben explicarse

El manifiesto actual solicita acceso amplio a páginas HTTP/HTTPS porque necesita inspeccionar y operar la pestaña que el usuario selecciona. El permiso puede mostrar una advertencia sensible durante la instalación. La extensión transmite a Mon IA la captura y el texto visible de la pestaña elegida cuando el usuario usa Mon Chrome. No debe utilizarse con páginas donde estén expuestos contraseñas, códigos, datos bancarios u otra información privada.

Antes de una publicación pública conviene revisar si se puede reducir el acceso por sitio mediante permisos opcionales sin romper la selección de pestañas ni la conexión de la página de Mon IA. La ficha y política de privacidad deben describir los datos leídos, cuándo se transmiten, para qué se usan, cuánto tiempo se conservan y cómo contactar al responsable.

## Prueba antes de invitar a usuarios

- Probar instalación limpia, conexión a la URL HTTPS real de Mon IA y reconexión después de reiniciar Chrome.
- Probar selección y cierre de pestañas, caducidad de sesión, parada de emergencia y acciones bloqueadas.
- Verificar que cada cuenta de Mon IA ve únicamente sus datos autenticados en la aplicación.
- Verificar que dos equipos separados pueden usar Mon Chrome al mismo tiempo sin compartir sesiones.
- Probar dos ventanas de Mon IA en un mismo perfil y confirmar el límite actual de una sola sesión activa.
- Verificar la política de privacidad y la información visible de permisos antes de enviar a revisión.

## No confundir las dos publicaciones

- **Mon IA (web):** se publica desde el repositorio GitHub conectado a Vercel.
- **Mon Chrome (extensión):** se publica por separado en Chrome Web Store. Subir el ZIP de Mon IA a GitHub o desplegar Vercel no instala la extensión en los navegadores de los usuarios.


## Endurecimiento del puente (1.0.2)

`bridge.js` ya no se inyecta estáticamente en todos los sitios. Al confirmar la vinculación desde el popup, el service worker registra dinámicamente el puente solo para el origen exacto de Mon IA; las páginas objetivo se inspeccionan con `scripting` cuando la persona inicia el control. Los URLs de pestañas y sesiones eliminan parámetros de consulta que suelen contener tokens, códigos o credenciales antes de devolverlos a la interfaz.
