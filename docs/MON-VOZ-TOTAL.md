# Mon Voz Total (18–19 dic 2026)

- **Control por voz de todo Mon IA** (`src/lib/voiceCommands.ts`): las órdenes («abre Mon Code», «nuevo chat», «crea una imagen de…», «modo oscuro», «recuérdame…», «chat temporal», «minimízate») se reconocen en el dispositivo y no gastan mensajes. Lo demás va al chat. Barra pequeña para seguir hablando mientras se usa la app. Atajo Ctrl+Mayús+Espacio.
- **Mon Live con cámara** (`src/lib/cameraShare.ts`) en teléfono y computadora. `vercel.json` ahora permite `camera=(self)`.
- **Mon Dive en el teléfono**: subir capturas; en Android, app **Mon Dive** (`android-dive/`) que comparte la pantalla en vivo y la sirve en `127.0.0.1:47610` solo a la web oficial, con código de 6 cifras.
- **MonLocal 0.6.0**: instalador de un clic construido por GitHub Actions; ya autoriza `https://mon-ia-system.vercel.app` (antes había que compilarlo con Node.js y escribir el dominio).
- Descargas: `.github/workflows/apps.yml` construye `MonLocal-Setup.exe` y `Mon-Dive-Android.apk` y los sube a la página de descargas `descargas` del repositorio en cada cambio en `main`.
- **Chat temporal**, **Mon Estudio** (resumen, tarjetas, quiz y podcast con voces del dispositivo), **Notas de voz**, **«Oye Mon»** (apagado por defecto), **compartir desde otras apps** (share_target) y accesos directos, **seguir en otro dispositivo** (aviso y QR), **avisos al teléfono** (Web Push sin librerías; claves en `secrets/vapid`, se crean solas).
- La firma del APK (`android-dive/app/mon-dive.keystore`) es de prueba y está en el repositorio. Para Google Play hace falta una clave privada propia.
