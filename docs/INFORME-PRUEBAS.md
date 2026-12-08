# Informe de pruebas — Mon IA 1.6.2 ampliada

Fecha de trabajo: 7 de diciembre de 2026.

## 1. Pruebas superadas

- Inspección y extracción del ZIP original sin sobrescribirlo.
- `node --check` de `monlocal/main.cjs`.
- Smoke test automatizado del puente Electron con stubs, sin instalar Electron:
  - `/health` responde.
  - `/system/resources` informa recursos.
  - `/arduino/status` detecta estado CLI.
  - origen externo no autorizado recibe 403.
  - origen local explícito permitido.
  - cabecera Host de DNS rebinding es rechazada.
  - carga Arduino sin `confirm: true` es rechazada.
  - instalador Arduino CLI se limita a Windows x64.
  - el usuario puede autorizar un origen HTTPS exacto desde el cliente local.
  - proxy de streaming de chat Ollama funciona con respuesta simulada.
- Transpilación sintáctica de los 75 archivos TS/TSX de `src/` y `server/`: 0 diagnósticos de sintaxis (no equivale a type-check completo).
- Type-check estricto superado para `server/router.ts`, `src/lib/monLocal.ts` y `src/lib/localCanon.ts`.
- Smoke test del puente local: 11 comprobaciones superadas, incluyendo CORS/Host, confirmaciones y proxy NDJSON simulado.
- `node --check` superado para `monlocal/main.cjs` y `monlocal/smoke-test.cjs`.
- JSON válido y dependencias raíz `package.json` / `package-lock.json` consistentes.
- JSON de package.json y package-lock.json parsean correctamente.
- FQBN y nombres de cores se restringen mediante allowlists en el puente.
- El seed de canon refleja el número 68,947,000 y las correcciones de Mone/Zorry.

## 2. Errores encontrados y corregidos

- Se eliminó la autorización de cualquier subdominio `*.vercel.app`; se requiere el origen HTTPS exacto.
- Se añadió validación de Host para mitigar DNS rebinding.
- Se restringieron FQBN, cores, bibliotecas, puertos y baudios aceptados.
- Se exige confirmación para cargas a placa y eliminación de modelos/cores.
- Se añadió descarga Arduino CLI 1.6.0 con SHA-256 fijado y verificado antes de instalar.
- Se corrigió el dato de universos de 68,947 a 68,947,000.
- Se corrigió la descripción de Zorry para no atribuirle todos los poderes de Mone ni Sobrecarga Mágica.
- Se añadió migración de seed que solo corrige descripciones antiguas exactas y no pisa modificaciones manuales del creador.
- Se conectó el chat de Local Computadora a Ollama con streaming y almacenamiento de historial local separado; no hace fallback a nube.
- Se añadió el extracto offline del canon confirmado proporcionado por el creador.
- Se añadió una marca administrativa «Visión probada» y el backend omite rutas no verificadas cuando un mensaje contiene imágenes.
- Las descargas locales ahora se ofrecen solo para alias habilitados con identificador exacto y ficha oficial HTTPS de Ollama confirmada por el administrador; los requisitos RAM/almacenamiento en 0 se tratan como desconocidos.

## 3. Pruebas no realizables en este entorno

- `npm ci` completo: el registro de npm no respondió de forma fiable (resolución de red/timeout). No se instalaron todas las dependencias.
- `npm run build`: no completó porque faltan las dependencias/types de React, Vite y el resto del proyecto.
- `npm run test:server`: no se ejecutó porque `vitest` no está instalado.
- `npm run test:rules`: no se ejecutó porque Firebase CLI no está instalado.
- `npm run build`, TypeScript type-check completo y Vite production build.
- `npm run test:server` y `npm run test:rules`.
- Firebase Auth, Firestore, Storage y rules contra un emulador real.
- Integración con Ollama instalado, descarga real de modelos, inferencia real y cancelación con un modelo.
- Instalación de Arduino CLI 1.6.0 en Windows, extracción PowerShell y comprobación del ejecutable.
- Instalación de cores, biblioteca Servo, compilación de sketches en Windows.
- Detección COM, carga física y monitor serial: no hay cable USB de datos ni placa conectada.
- Build NSIS, firma, instalación/desinstalación y pruebas de MonLocal en Windows.
- APK Android, compilación Gradle y pruebas instrumentadas.

## 4. Limitaciones conocidas

- El instalador MonLocal no se generó en este entorno. `monlocal/package-lock.json` aún no existe; `npm install` debe ejecutarse en Windows para resolver y fijar dependencias antes de producir un instalador reproducible. Se incluye el proyecto Electron y el comando `npm run dist:win` para Windows.
- Ollama debe instalarse desde su sitio oficial; no se redistribuye en el instalador MonLocal.
- El administrador confirma manualmente la ficha oficial del modelo; no existe un sondeo automático del catálogo remoto. Ollama valida el identificador al descargar. Los requisitos de RAM/almacenamiento deben ser configurados por el administrador; si son 0, se consideran desconocidos.
- La comprobación de espacio se ejecuta cuando Ollama informa el tamaño total durante la descarga; no es una estimación previa garantizada.
- Detección GPU no implementada.
- El chat local es texto; visión local no está habilitada. Las rutas cloud con imagen requieren la marca «Visión probada» del administrador.
- El extracto de canon offline no sustituye la enciclopedia completa de Firestore.
- El editor C++ tiene resaltado básico y numeración, pero no formateador Arduino ni diagnósticos C++ estáticos; la compilación Arduino CLI devuelve errores reales.
- El gestor de archivos guarda/abre archivos `.ino` individuales, no proyectos multifichero completos.
- Arduino IDE se detecta solo en rutas habituales de Windows; no se automatiza su instalación.
- Android es arquitectura documentada, no código ejecutable.

## Estado global

**No declarar Mon IA como versión final certificada.** Esta copia integra avances funcionales importantes y pruebas de seguridad del puente local, pero requiere build/type-check completos, integración real Windows/Ollama/Arduino, pruebas Firebase y generación/verificación del instalador.

## Revisión adicional v1.6.3 (8 de diciembre de 2026)

Cambios incorporados:
- Renderizado de imágenes Markdown seguras y encuestas locales `mon-poll`.
- Imágenes de la enciclopedia asociadas a respuestas sobre apariencia (máximo dos por respuesta para mantener el documento de Firestore dentro de límites razonables).
- Selector de generación/edición de Mon Pics y guía de estilo editable por el administrador.
- Modos de trabajo de Mon Code y directrices adicionales editables por el administrador.
- Enciclopedia ampliada y validada estructuralmente.

Validación efectuada en este entorno:
- JSON: válido; 68 entradas; sin IDs duplicados, nombres duplicados exactos, relaciones rotas, campos obligatorios vacíos ni estados/categorías inválidos.
- TypeScript: revisión sintáctica sin diagnósticos de sintaxis en los archivos modificados.
- Build y pruebas Vitest: no ejecutables aquí porque `npm ci` no terminó de instalar dependencias (tiempo de espera). Deben ejecutarse en el equipo del proyecto antes de desplegar.


## Revisión 1.6.7 — 8 diciembre 2026
- Se amplió la enciclopedia con rangos, dominios, Black Flash, técnicas V/TKI, monstruos/maldiciones, transferencias, combate, torneos, maestros y liderazgo.
- Se agregaron pruebas unitarias para expansión temática de consultas y para la presencia del canon esencial en el prompt.
- Se revisó sintaxis TypeScript/TSX de archivos modificados mediante transpilación, y se validó la estructura JSON y los IDs únicos.
- No se ejecutó `npm run build` ni `npm run test:server`: el entorno no contiene dependencias instaladas. Deben ejecutarse después de `npm ci`.
