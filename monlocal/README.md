# MonLocal Desktop 0.5.0

MonLocal es el componente Electron de Mon IA. No es un motor de IA original: administra Ollama (tercero) y Arduino CLI (herramienta oficial Arduino) mediante operaciones limitadas.

Para ejecutar y empaquetar en Windows, consulta `../docs/MONLOCAL-WINDOWS.md`.

- Desarrollo: `npm install` y `npm start`.
- Instalador Windows NSIS: `npm run dist:win`.
- Puente HTTP local: `127.0.0.1:32145`.
- No cambies el host a `0.0.0.0` ni permitas dominios comodín.
- El instalador MonLocal no incluye Ollama ni Arduino IDE.

- Control del equipo (Mon Dive Fase 2): `control.cjs`, rutas `/control/*`. Apagado por defecto; cada sesión pide permiso en un diálogo nativo, dura 10 min y se corta con Ctrl+Alt+Esc. Solo Windows (PowerShell + SendInput, sin dependencias nuevas).
- Terminal local: rutas `/terminal/*`. Usa PowerShell en Windows, zsh en macOS o bash en Linux. Trabaja desde una carpeta elegida con selector nativo, pide aprobación nativa para cada comando, limita a 2 procesos, 10 min por proceso y 180 000 caracteres por salida. No es una caja de arena ni una TTY completa; en esta versión los procesos no reciben entrada de teclado después de iniciarse. El empaquetado Electron incluye `terminal.cjs`.
