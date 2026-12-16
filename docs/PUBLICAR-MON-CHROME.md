# Publicar Mon Chrome para instalación con un clic

## Estado actual

La fuente de la extensión está en `monchrome/` y usa Manifest V3. Todavía requiere instalación manual para pruebas y **no está publicada en Chrome Web Store**.

## Paquete de carga

El ZIP para Chrome Web Store debe tener `manifest.json` en la raíz del archivo. No debe incluir una carpeta padre `monchrome/`.

Desde la raíz del repositorio:

```powershell
Compress-Archive -Path .\monchrome\* -DestinationPath .\Mon-Chrome-Web-Store.zip -Force
```

## Antes de enviar a revisión

- Confirmar URL oficial de soporte y política de privacidad pública.
- Explicar qué contenido de pestaña lee la extensión, cuándo lo envía a Mon IA, para qué se utiliza y cómo se elimina.
- Revisar si los permisos `http://*/*` y `https://*/*` pueden reducirse o migrarse a permisos opcionales sin romper el producto.
- Preparar iconos, capturas reales, descripción, categoría y correo de soporte.
- Probar instalación limpia y reconexión en distintos equipos/cuentas.
- Publicar mediante Chrome Developer Dashboard y esperar aprobación antes de anunciar el enlace.

La instalación final para el usuario será: abrir la ficha oficial, pulsar **Añadir a Chrome**, iniciar sesión en Mon IA, pulsar el icono de Mon Chrome y confirmar el dominio mostrado. Después solo deberá recargar Mon IA. Vercel no instala ni actualiza extensiones del navegador.
