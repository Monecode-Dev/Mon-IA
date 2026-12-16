# Revisión técnica — Mon IA 1.9.8 (Terminal local)

## Base revisada

Se trabajó sobre el candidato 1.9.7 y se contrastó `.env.production` con el ZIP original 1.9.5 adjunto en la conversación. No se publicó nada en GitHub ni en Vercel.

## Firebase / variables de entorno

- Se restauró exactamente `.env.production` del ZIP 1.9.5 (comparación binaria correcta).
- El archivo contiene solo seis variables `VITE_FIREBASE_*` de configuración pública web: API key de Firebase para cliente, dominio de Auth, ID de proyecto, bucket, sender ID y app ID.
- No contiene `FIREBASE_SERVICE_ACCOUNT`, claves de proveedores de IA ni credenciales de administrador.
- `.gitignore` incluye `!.env.production` para que el archivo no desaparezca del repo.
- Las seis variables públicas del cliente no se trasladan a Vercel. Las credenciales privadas que necesite el backend siguen siendo un asunto separado y se configuran en el entorno seguro del backend.

## Mon Terminal

- Nueva pestaña persistente Terminal local y acceso global desde la barra superior y el menú lateral; también se puede abrir escribiendo `/terminal` en el chat.
- MonLocal incorpora rutas `/terminal/status`, `/terminal/choose-workspace`, `/terminal/run`, `/terminal/jobs/:id` y `/terminal/stop`.
- Cada comando requiere confirmación nativa de MonLocal mostrando el comando completo y la carpeta de trabajo.
- PowerShell en Windows, zsh en macOS y bash en Linux; Mon adapta la sugerencia de comandos al shell detectado.
- Hasta 2 procesos activos o esperando aprobación, 10 minutos por proceso, 180 000 caracteres de salida y 20 trabajos recientes; los trabajos terminados caducan a los 5 minutos.
- Se corrigió la reserva de cupos para que solicitudes simultáneas esperando aprobación no superen el máximo.
- El módulo `terminal.cjs` está incluido explícitamente en los archivos del instalador Electron; sin él, MonLocal empaquetado no podía cargar el puente.
- Bloqueo básico de algunas operaciones destructivas de sistema.
- La carpeta elegida solo define el directorio inicial (`cwd`), no constituye un sandbox del sistema operativo. Los comandos ejecutan con los permisos de la cuenta local.
- El botón «Pedir ayuda a Mon» envía tarea, carpeta y shell al chat, donde Mon puede preparar un plan/comandos para revisar. La persona autoriza la ejecución por separado.
- Esta fase no es una TTY/PTY interactiva completa: no permite introducir respuestas de teclado en procesos que las soliciten. Tampoco implementa todavía edición autónoma ilimitada de archivos ni un ciclo de agente Claude Code completo.

## Pruebas ejecutadas

- `node --check monlocal/main.cjs`: correcto.
- `node --check monlocal/terminal.cjs`: correcto.
- `node --test monlocal/terminal.test.cjs`: 6/6 correctas.
- Transpilación sintáctica con TypeScript global para `src/App.tsx`, `src/components/Sidebar.tsx`, `src/components/MonTerminal.tsx`, `src/lib/monTerminal.ts` y `src/lib/commands.ts`: sin errores de sintaxis.
- Verificación del empaquetado: `monlocal/package.json` incluye `terminal.cjs`.
- Verificación de `.env.production`: seis variables públicas Firebase esperadas; comparación binaria igual al archivo de 1.9.5.
- Verificación de `.gitignore`: existe excepción `!.env.production`.
- ZIP de distribución: integridad del archivo comprobada después del empaquetado.

## No verificado todavía

- `npm run build` y chequeo de tipos completos: las dependencias no están completas en caché de npm en este entorno; `npm ci --offline` se detuvo por un paquete ausente (`zwitch@2.0.4`).
- Arranque real del puente Electron y diálogo de confirmación en Windows.
- Ejecución de `npm run build`, `git`, `python` y procesos persistentes desde una terminal real de Windows.
- Generación e instalación del NSIS `.exe` en Windows. El ZIP contiene el código fuente actualizado de MonLocal, no un instalador compilado.
- Pruebas de todas las funciones existentes, Firebase emulators, pruebas E2E y carga simultánea de 200 usuarios.
- TTY/PTY completa y ciclo autónomo de agente (proponer → pedir aprobación → ejecutar → devolver salida → corregir), además de lectura/escritura local de archivos con revisión de diffs.

## Decisión de publicación

**No publicar todavía como versión para público general.** Primero hay que validar el build web y generar/probar el nuevo MonLocal 0.5.0 en Windows. La antigua instalación de MonLocal no tendrá las rutas de terminal hasta que se actualice.
