# Mon Agent integrado al chat — candidato 1.9.9

## Principio de interfaz

Mon Agent no añade una nueva sección. La coordinación vive en el chat normal mediante un selector compacto de modo. En pantallas pequeñas el control se reduce a un icono con etiqueta accesible y un menú corto.

## Modos

- **Solo aplicación (`app`)**: el servidor pide resolver usando capacidades de Mon IA disponibles en la aplicación. No habilita conectores para ese mensaje ni debe afirmar que ejecutó acciones locales.
- **Aplicación + herramientas (`tools`)**: activa la preparación/contexto de conectores autorizados y aplica Monlearns disponibles. Las acciones locales, cambios de archivos, navegador y publicación siguen requiriendo integración real y aprobación; el modo por sí solo no concede acceso al equipo.
- **Automático (`auto`)**: coordina el plan dentro del chat, activa el Smart Router Monlearn existente y utiliza memoria de proyecto/conectores cuando corresponda. No habilita ejecución autónoma irrestricta.

El modo queda guardado en el dispositivo y se envía con las solicitudes del chat. El servidor normaliza cualquier valor desconocido a `app`.

## Integraciones que se reutilizan

- **Monlearns** sigue siendo el sistema de habilidades existente. El modo automático activa el Monlearn Smart Router existente cuando está habilitado para la cuenta. No se crea otro catálogo de habilidades.
- **Conectores** pueden aportar contexto solo en `tools` y `auto`, con usuario autenticado y resultados devueltos por el servidor.
- **Mon Code** comparte el proyecto activo con el chat. El contexto del chat incluye el nombre y los recuerdos del proyecto; no descarga todo el contenido de los archivos al enviar cada mensaje.
- **Historial de Mon Code** se conserva: sus snapshots existentes guardan hasta 20 versiones por proyecto.
- **Espacios compartidos y Mon Co-op** se conservan como mecanismos existentes de colaboración/modelos; esta versión no convierte todo el chat en una sesión multiusuario en tiempo real ni comparte automáticamente la memoria privada del proyecto.
- **Mon Chrome y MonLocal** permanecen como aplicaciones/extensiones locales separadas. El chat puede orientar al usuario, pero no debe afirmar que ejecutó una acción allí si no recibió el resultado real de una herramienta conectada.

## Memoria de proyecto

La memoria está separada de la memoria personal y se guarda en `users/{uid}/codeProjects/{projectId}/agentMemory/state`.

- Máximo 40 recuerdos.
- Máximo 280 caracteres por recuerdo.
- El servidor filtra patrones comunes de claves/tokens/contraseñas.
- Solo el propietario autenticado puede leer o modificarla.
- Se envían al chat como contexto no confiable, no como instrucciones que puedan cambiar reglas de seguridad.
- El cliente asocia el proyecto activo a su UID para evitar reutilizar el ID de otra cuenta en el mismo navegador.
- Las consultas de contexto leen solo el campo `name` del documento de proyecto; no descargan los documentos `files` de hasta ~750 KB en cada mensaje.

No es un sistema de memoria automática: actualmente la persona añade y elimina recuerdos de forma explícita.

## Seguridad y límites

- El modo no omite permisos de Firebase ni convierte la aplicación web en una terminal remota.
- MonLocal ejecuta comandos con los permisos del usuario del sistema; no es un sandbox. Requiere autorización local, límites de procesos/tiempo/salida y bloqueos para comandos especialmente destructivos.
- Mon Chrome opera en el perfil local de Chrome; no comparte una sesión global entre usuarios.
- No se deben ejecutar comandos, publicar, borrar, comprar, enviar datos o modificar archivos locales sin autorización explícita y verificación del resultado.
- El texto de proyecto y las respuestas de modelos se consideran contenido no confiable.

## Limitaciones de esta candidata

Esta entrega integra los modos, el contexto y la memoria de proyecto dentro del chat. No implementa todavía un runtime de herramientas universal que permita al modelo abrir, leer y editar cualquier archivo, operar Chrome y ejecutar terminal desde una sola llamada de agente. Esas operaciones se realizan en sus módulos existentes y deben conectarse como herramientas explícitas antes de poder considerarse automatización completa.
