# Mon Terminal — v1.9.8

Mon Terminal añade una consola local compartida a Mon IA. Está disponible desde el botón Terminal de la barra superior y desde el menú lateral, por lo que se puede abrir mientras se usa Chat, Mon Code, Mon Pics, Mon Videos, Arduino u otro apartado.

## Arquitectura

- La interfaz web se comunica con MonLocal en `http://127.0.0.1:32145`.
- MonLocal es la aplicación Electron local; una página publicada en Vercel no puede abrir la terminal del equipo por sí sola.
- El origen HTTPS exacto de Mon IA debe estar autorizado en MonLocal, igual que los otros servicios locales.
- Windows usa PowerShell (`powershell.exe` por defecto); macOS usa zsh; Linux usa bash.
- La carpeta de trabajo se selecciona mediante un diálogo nativo y se guarda en `monlocal-settings.json` dentro de los datos de MonLocal.

## Flujo de uso

1. Instala y abre MonLocal en el mismo equipo donde está Chrome.
2. En MonLocal autoriza el origen HTTPS exacto de la web publicada.
3. En Mon IA abre Terminal local desde la barra superior o el menú lateral.
4. Pulsa «Elegir carpeta» y selecciona la carpeta del proyecto.
5. Escribe un comando como `npm run build`, `npm test` o `git status`.
6. Revisa la ventana nativa de MonLocal. Solo se ejecuta después de pulsar «Ejecutar comando».
7. Consulta la salida. Los procesos de larga duración se mantienen y se pueden detener desde la interfaz.

## Límites y protecciones

- Máximo 2 procesos activos.
- Máximo 10 minutos por proceso; MonLocal lo detiene al alcanzar ese límite.
- Máximo 180 000 caracteres de salida por proceso.
- Se conservan como máximo 20 trabajos recientes, además de los procesos activos; los trabajos terminados caducan a los 5 minutos.
- Cada comando requiere confirmación en una ventana nativa de MonLocal; el botón Cancelar no ejecuta nada.
- Bloqueo básico de comandos de apagado, formateo, administración de discos y algunos borrados masivos de raíz.
- El servicio escucha solo en `127.0.0.1`, valida `Host` y usa la lista de orígenes exactos autorizados.
- Al cerrar MonLocal, la aplicación solicita detener los procesos activos; verifica el Administrador de tareas si un proceso externo no termina.
- La lista de comandos reciente vive solo en el estado de la interfaz; MonLocal no guarda comandos ni salida en Firebase.

**Importante:** la carpeta seleccionada es el directorio inicial (`cwd`), no una caja de arena de sistema operativo. Los comandos se ejecutan con los permisos de tu cuenta y pueden acceder a otros archivos o a Internet. El bloqueo de operaciones destructivas no es una protección completa. Revisa cada comando, no autorices scripts desconocidos y no uses esta función con información privada que no quieras exponer a los modelos.

## Alcance de esta fase

Mon Terminal permite ejecutar comandos y observar procesos persistentes desde cualquier sección. El botón «Pedir ayuda a Mon» envía la tarea y la carpeta a Chat para que Mon sugiera un plan y comandos; la persona los revisa y los ejecuta con aprobación local.

Esta fase no implementa todavía entrada por teclado a procesos ya iniciados ni una TTY/PTY interactiva completa (por ejemplo, la interfaz de pantalla completa de herramientas CLI que exigen un terminal real), edición autónoma ilimitada de archivos ni un bucle de agente que pueda ejecutar comandos consecutivos sin intervención. Esas capacidades requieren una fase adicional, con herramientas locales de lectura/escritura de archivos, revisión de diffs, aprobaciones por operación, recuperación y pruebas de seguridad.

## Pruebas

Desde la raíz del repositorio:

```bash
npm run test:terminal
```

Desde `monlocal/`:

```bash
node --check main.cjs
node --check terminal.cjs
node --test terminal.test.cjs
```

El instalador NSIS debe generarse y probarse en Windows antes de distribuir esta función a usuarios finales.
