# MonLocal para Windows

## Qué hace esta versión

MonLocal es un proceso de escritorio Electron que expone un puente HTTP solo en `127.0.0.1:32145`. Administra el ciclo básico de Ollama, consulta recursos, lista/descarga/elimina modelos, envía chats locales en streaming, expone operaciones limitadas de Arduino CLI y ofrece Terminal local con autorización nativa por comando.

### Seguridad del puente

- Escucha únicamente en loopback.
- Rechaza cabeceras `Host` distintas de `127.0.0.1:32145` o `localhost:32145` para reducir DNS rebinding.
- No permite cualquier dominio `*.vercel.app`: el usuario autoriza el origen HTTPS exacto desde la ventana de MonLocal.
- Rechaza `Origin: null` excepto para la acción local de autorización del origen.
- No expone `nodeIntegration`; `contextIsolation` y `sandbox` están activados.
- Arduino CLI usa argumentos separados y listas permitidas de placas, cores y bibliotecas. La Terminal local sí ejecuta comandos de shell solicitados desde la interfaz, pero solo después de una confirmación nativa que muestra el comando y la carpeta de trabajo. Hay un bloqueo básico de algunas operaciones destructivas, límites de procesos, duración y salida; no es una caja de arena, no protege frente a código malicioso autorizado y no debe usarse con comandos que no entiendas.
- Las operaciones de carga, eliminación de modelos, instalación de CLI/bibliotecas y eliminación de cores exigen confirmación explícita.

El puente no es una frontera de seguridad frente a otros procesos locales del mismo usuario. No lo expongas a la red LAN ni cambies `HOST` a `0.0.0.0`.

## Instalación y ejecución

En Windows x64 con Node.js 22.x compatible. El proyecto fija Electron 45.6.1 y electron-builder 26.18.1; Electron 35 estaba fuera de soporte, por eso se actualizó a la rama estable soportada: https://releases.electronjs.org/.

```powershell
cd monlocal
npm install
npm start
```

Para generar el instalador NSIS:

```powershell
npm run dist:win
```

El resultado esperado se escribe en `monlocal/dist/`. La generación y firma del instalador deben probarse en Windows; no se ha generado un `.exe` en esta entrega.

## Ollama

Ollama es un motor de terceros. MonLocal no incluye ni redistribuye su instalador. Usa el botón de la ventana MonLocal para abrir `https://ollama.com/download/windows`.

- Si Ollama ya responde en `127.0.0.1:11434`, MonLocal lo detecta.
- Si no responde, MonLocal puede intentar ejecutar `ollama serve` si el ejecutable está en PATH.
- MonLocal solo detiene el proceso `ollama serve` que él mismo inició. No mata el servicio de Ollama que haya iniciado otra aplicación.
- El directorio de modelos se puede cambiar desde el selector de carpetas. La variable `OLLAMA_MODELS` del proceso tiene prioridad. Si Ollama se ejecuta como servicio externo, el cambio guardado en MonLocal no reconfigura ese servicio externo.

## Modelos Mon

Los alias `Mon-5.5`, `Mon-5.3-flash`, `Mon-6.3-smart`, `Mon-7.5`, `Mon-2.4-Picture`, `Mon-7.7`, `Mon-6.8-Code`, `Mon-10.2-Thinking` y `Mon-9.8-code` son etiquetas comerciales. El administrador configura identificador real, contexto, requisitos estimados, cuantización, modalidades y parámetros.

La administración escribe:
- `config/monLocal`: configuración privada de administración.
- `config/monLocalCatalog`: subconjunto de metadatos no secretos, legible por la app. Las reglas de Firestore permiten lectura pública de ese documento y solo administradores pueden escribirlo.

El cliente ofrece como alias seleccionables únicamente los que estén habilitados y cuyo modelo esté instalado. La descarga real se valida contra el motor Ollama; un identificador inválido produce error y no se muestra como instalado.

Antes de descargar:
- confirma que el identificador y licencia correspondan al modelo deseado;
- comprueba espacio libre y RAM;
- revisa el tamaño real informado por Ollama durante el inicio de la descarga.

Si el tamaño total comunicado supera el espacio libre detectado, MonLocal cancela la descarga. La comprobación llega cuando el registro del modelo informa el tamaño; no es una estimación previa del catálogo. La descarga reanudable depende del comportamiento del motor/registro.

## Chat local

El chat local:
- usa el modelo local seleccionado;
- transmite tokens desde Ollama;
- no consulta la API de nube ni cambia automáticamente a ella;
- guarda conversaciones en `localStorage` del navegador, sin Firestore;
- incluye un extracto offline del canon entregado por el creador, pero no la enciclopedia completa de Firestore;
- no admite imágenes ni visión en esta versión. La ruta cloud solo envía imágenes a proveedores/modelos que el administrador haya marcado como «Visión probada» después de verificarlos.

La configuración de contexto, temperatura, top-p y tokens máximos proviene del alias seleccionado y se limita en MonLocal antes de enviarse a Ollama.

## Recursos

Se consulta RAM total/libre, CPU, núcleos y espacio libre del directorio de modelos. La detección GPU no está implementada y se informa como no disponible. Los requisitos mínimos de cada alias son estimaciones que introduce el administrador, no garantías universales de rendimiento. El valor 0 significa «sin dato verificado» y no se usa para recomendar el modelo. Para seleccionar un alias de chat local, el administrador debe declarar explícitamente la modalidad de texto. El contexto/tokens son parámetros solicitados al motor, no una afirmación de contexto máximo soportado por el modelo.

## Variables de entorno web/backend

El archivo `.env.production` del proyecto contiene únicamente la configuración pública web `VITE_FIREBASE_*` de Firebase y se conserva en el repositorio para que Vite compile producción; no son claves secretas y no hace falta duplicarlas en Vercel. `.env.example` sirve como plantilla de desarrollo local y puedes copiarlo a `.env.local`.

Las credenciales privadas de proveedores y backend (por ejemplo `FIREBASE_SERVICE_ACCOUNT`, `CLOUDFLARE_AI_TOKEN`, `MON_ADMIN_BOOTSTRAP_UID`) deben configurarse en el entorno seguro de Vercel/Firebase según el despliegue existente. Nunca las pongas en `VITE_*`, en el repositorio ni dentro del instalador Electron.
