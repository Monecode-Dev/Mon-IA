# Instalar MonLocal 0.5.0 en Windows

Mon IA 1.9.8 incorpora la interfaz Terminal, pero la ejecución local requiere actualizar también la aplicación de escritorio MonLocal. La versión anterior no incluye las rutas `/terminal/*`.

## Crear el instalador

1. Descomprime el ZIP completo de Mon IA 1.9.8.
2. Instala Node.js 22.x en Windows si todavía no está instalado.
3. Abre PowerShell dentro de la carpeta `Mon-IA-main` y ejecuta:

```powershell
Set-Location .\monlocal
npm install
npm run dist:win
```

4. El instalador se genera en `monlocal\dist\MonLocal-Setup-0.5.0.exe`.
5. Ejecuta el instalador y abre MonLocal.
6. En MonLocal, autoriza el origen HTTPS exacto de Mon IA (por ejemplo, el dominio real de tu despliegue, sin rutas ni parámetros).
7. Abre Mon IA, recarga la página y entra a Terminal desde el botón superior, el menú lateral o escribiendo `/terminal` en el chat.
8. Elige una carpeta y prueba primero comandos inocuos como `pwd`, `Get-Location`, `node --version` o `git status`.

## Importante

- Cada comando muestra una confirmación nativa con el comando completo. Cancela si no reconoces lo que aparece.
- La carpeta seleccionada es el directorio inicial, no un sandbox. Los procesos tienen los permisos de tu cuenta.
- En esta fase no se puede escribir dentro de un proceso que esté esperando entrada interactiva; no sustituye todavía a una TTY/PTY como la de una terminal completa.
- MonLocal limita a dos procesos activos, diez minutos por proceso y 180 000 caracteres de salida.
- El instalador no incluye Ollama ni Arduino IDE.
- La terminal funciona en el equipo donde MonLocal está instalado. No abre la terminal del servidor Vercel ni comparte una terminal entre usuarios.
