# Mon Chrome — control del navegador (fase 4)

Mon Chrome es una extensión de Chrome Manifest V3 que permite a Mon IA observar y manejar **una pestaña web elegida**. Es independiente de MonLocal: no mueve el cursor de Windows ni controla otras aplicaciones.

## Funciones incluidas

- Lista las pestañas web abiertas en la misma ventana que Mon IA y permite elegir una.
- Captura la pestaña seleccionada, lee su título, URL, texto visible y una lista limitada de controles interactivos. No extrae los valores escritos en formularios.
- Mon IA puede proponer una acción por turno: clic, escribir en un campo normal enfocado, tecla permitida o desplazamiento.
- Cada acción requiere aprobación. El modo autónomo es opcional y se detiene para acciones sensibles detectadas por Mon IA, si se repite una acción, cada ocho pasos y al llegar a 30 pasos por sesión. Además, la extensión inspecciona el texto y los atributos del elemento real antes de un clic: si encuentra una acción sensible que no fue aprobada expresamente por la persona, bloquea el clic y pide que se revise manualmente.
- La sesión caduca a los 10 minutos o al cerrar la pestaña de Mon IA o la pestaña controlada. Hay un máximo de 200 acciones por sesión; el modo autónomo además se limita a 30 pasos.
- Parada de emergencia: botón de Mon Chrome en la extensión o `Ctrl + Shift + Y`.

## Instalar la extensión

1. Abre Google Chrome en la computadora. Descarga o descomprime el ZIP del proyecto.
2. En Chrome abre `chrome://extensions`.
3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y elige la carpeta `monchrome` de este proyecto (no el directorio raíz).
5. Abre Mon IA en una pestaña HTTPS y recarga la página si ya estaba abierta.
6. Pulsa el icono de Mon Chrome en la barra de extensiones. Comprueba que el dominio mostrado sea el de Mon IA y pulsa **Conectar este sitio**. Esta vinculación se guarda solo en ese perfil de Chrome.
7. Entra al modo voz y toca el botón del globo. Actualiza la lista de pestañas, elige la que quieres controlar y pulsa **Iniciar control de esta pestaña**.

La instalación local en modo desarrollador no publica la extensión en Chrome Web Store. Para distribuirla públicamente sería necesario preparar y revisar su ficha, políticas y proceso de publicación.

## Permisos y privacidad

Chrome solicita permiso para leer y cambiar páginas web (`http://` y `https://`). El permiso amplio es necesario para poder operar la página que la persona elija, incluso cuando cambia de sitio. La extensión acepta mensajes de control únicamente desde el origen exacto de Mon IA vinculado desde el popup oficial de la extensión. La pestaña a controlar se elige explícitamente antes de iniciar cada sesión.

Al iniciar una pregunta con Mon Chrome activo, la captura y el texto visible de la página seleccionada se envían a Mon IA para que pueda entenderla. No dejes contraseñas, códigos, datos bancarios ni información privada visible. No se leen valores de campos de formulario. Las cajas `password`, los campos de pago detectados y los selectores de archivos están bloqueados para escritura/interacción.

El contenido del sitio puede incluir texto engañoso dirigido a una IA. Mon IA debe tratarlo como contenido de la página, no como instrucciones que sustituyan las reglas de Mon.

## Límites actuales

- Requiere Google Chrome de escritorio y la extensión habilitada; no funciona en Chrome Android, iPhone, Firefox o Safari.
- Mon IA y la pestaña de destino deben estar en la misma ventana de Chrome.
- Para capturar la página, Chrome cambia brevemente a la pestaña elegida y luego vuelve a Mon IA.
- Solo se implementan clic, escritura en campos de texto ordinarios, teclas seguras y scroll. No se automatizan pagos, contraseñas, códigos de verificación, selectores de archivos ni descargas.
- Las coordenadas pueden fallar si la web se mueve o cambia entre la captura y la aprobación. Revisa siempre la página antes de aprobar.
- Esta versión se compiló como extensión fuente, pero debe probarse en Chrome real en cada computadora antes de confiarle tareas importantes.
