# MonLocal Desktop

MonLocal es el componente Electron de Mon IA. No es un motor de IA original: administra Ollama (tercero) y Arduino CLI (herramienta oficial Arduino) mediante operaciones limitadas.

Para ejecutar y empaquetar en Windows, consulta `../docs/MONLOCAL-WINDOWS.md`.

- Desarrollo: `npm install` y `npm start`.
- Instalador Windows NSIS: `npm run dist:win`.
- Puente HTTP local: `127.0.0.1:32145`.
- No cambies el host a `0.0.0.0` ni permitas dominios comodín.
- El instalador MonLocal no incluye Ollama ni Arduino IDE.
