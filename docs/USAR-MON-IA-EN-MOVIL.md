# Mon IA en computadoras y teléfonos

## Estado de esta versión

Mon IA conserva su interfaz web responsive y su manifiesto PWA (`public/manifest.webmanifest`). Se puede añadir a la pantalla de inicio desde un navegador compatible. Esto ofrece un acceso tipo aplicación sin obligar a instalar un APK o una app iOS por ahora.

El modo **Local Teléfono** descrito en `docs/MODO-LOCAL.md` se ejecuta en el navegador del teléfono mediante WebAssembly; no equivale a una app Android nativa.

## Instalar en Android

1. Abre la URL HTTPS de Mon IA en Chrome.
2. Abre el menú de Chrome.
3. Selecciona **Instalar aplicación** o **Añadir a pantalla de inicio** (el texto depende del dispositivo/versión).
4. Confirma. Mon IA aparecerá como acceso independiente.

## Instalar en iPhone/iPad

1. Abre la URL HTTPS en Safari.
2. Pulsa **Compartir**.
3. Selecciona **Añadir a pantalla de inicio**.
4. Confirma el nombre y añade el acceso.

## Diseño móvil

El selector del agente vive en la barra del chat y se compacta en pantallas estrechas. No se añade una pestaña independiente de Mon Agent. Los apartados existentes siguen disponibles mediante la navegación actual.

## App nativa

No se incluye un APK firmado ni una app lista para App Store en esta entrega. Una app nativa requeriría proyecto Android/iOS, compilación, pruebas en dispositivos, revisión de permisos, firma y publicación separada. La PWA es la vía menos pesada para el lanzamiento web actual.
