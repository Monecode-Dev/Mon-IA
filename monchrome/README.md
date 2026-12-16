# Instalar Mon Chrome

Esta carpeta contiene la extensión Manifest V3 de Mon IA.

## Para una instalación de prueba

1. En Chrome abre `chrome://extensions`.
2. Activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y selecciona esta carpeta `monchrome`.
4. Abre Mon IA en una pestaña HTTPS y recárgala.
5. Pulsa el icono de Mon Chrome en la barra de extensiones y confirma **Conectar este sitio**. Comprueba que el dominio mostrado sea el dominio oficial de Mon IA.
6. En Mon IA abre el modo voz y utiliza el botón del navegador para elegir una pestaña.

La conexión se guarda localmente en esa instalación. No hay que copiar ni pegar la URL en una página de opciones. Para cambiar de dominio, abre Mon IA en el dominio nuevo, pulsa el icono de Mon Chrome y confirma **Cambiar sitio vinculado**.

La extensión necesita permisos para leer y modificar páginas web para poder operar la pestaña elegida. Solo acepta órdenes desde el origen exacto vinculado desde el popup oficial de la extensión. El modo autónomo vuelve a revisar el texto real del botón o enlace y bloquea clics sensibles si no llevan aprobación humana. El atajo `Ctrl + Shift + Y` detiene cualquier sesión activa.
