# Estado de compilación — Mon IA 1.9.11

## Resultado en el entorno de preparación

La compilación completa **no pudo ejecutarse** en el entorno de preparación porque la instalación limpia de dependencias (`npm ci`) no pudo resolver `registry.npmjs.org` y devolvió `EAI_AGAIN` (fallo de resolución DNS). Al quedar incompleto `node_modules`, los comandos `tsc -b` y `tsc -p tsconfig.server.json` no pudieron realizar una comprobación real de tipos, y tampoco se pudo ejecutar Vite.

No se debe interpretar este bloqueo como un build correcto ni como un fallo confirmado del código fuente.

## Cambios adicionales de Mon Pulse 1.9.11

- Modelo principal actualizado a `gemini-3.8-flash`, respaldo `gemini-3.5-flash-lite`.
- Las opciones antiguas `gemini-2.0-*` y `gemini-2.5-*` se migran al modelo actual.
- Se devuelve la cuota global de búsqueda cuando el proveedor rechaza la petición antes de aceptarla.
- Se identifica por separado clave ausente, autenticación, cuota, limitación del proveedor, modelo no disponible y resultados vacíos.
- Se añadieron pruebas para la migración de modelos, fallback, redacción de claves y extracción de fuentes.

## Comprobaciones que sí finalizaron

- `node --test monlocal/terminal.test.cjs monchrome/service-worker.test.cjs`: 12 pruebas aprobadas.
- Pruebas aisladas de los helpers TypeScript de búsqueda: 5/5 aprobadas mediante transpilación con TypeScript global; Vitest completo sigue pendiente.
- Análisis sintáctico de JavaScript/JSX de archivos `.js`, `.cjs` y `.mjs`: aprobado.
- Análisis sintáctico de 256 archivos `.ts`/`.tsx`: sin errores sintácticos. `src/vite-env.d.ts` se excluyó de transpileModule porque es un archivo de declaraciones y no genera JavaScript.
- 37 archivos JSON: todos válidos.
- `package.json` y el paquete raíz de `package-lock.json`: dependencias declaradas coincidentes; lockfile v3.
- Se corrigieron los comandos `test:rules` y `test:storage-rules` para iniciar los emuladores con el mismo `projectId` que usan las pruebas (`mon-ia-rules-test`).
- `.env.production`: coincide byte por byte con el archivo original de Mon IA 1.9.5.
- El ZIP de entrada no incluía una carpeta `node_modules`; la carpeta parcial creada por el intento de instalación no se incluirá en la entrega.

## Verificación automática al subir a GitHub

Se agregó `.github/workflows/verify.yml`. Al subir la rama a GitHub, GitHub Actions ejecutará en runners limpios:

1. `npm ci`
2. `npm run build`
3. `npm run test:server`
4. `npm run test:terminal`
5. `npm run test:chrome`
6. Pruebas de reglas Firestore y Storage con emuladores Firebase.
7. Pruebas E2E de Firebase definidas por el proyecto.

La publicación debe esperar a que los dos trabajos de Actions terminen correctamente. Si alguno falla, hay que corregirlo antes de desplegar. Importante: una integración automática de Vercel puede iniciar un despliegue al recibir un push aunque Actions aún esté ejecutándose. Sube primero a una rama de prueba y promueve a `main` solo cuando ambos trabajos pasen, o configura protección de rama para exigir estos checks.

## Alcance

Este informe no certifica pruebas de carga de 200 usuarios, revisión de seguridad externa, disponibilidad de proveedores de IA, funcionamiento real de credenciales Firebase de producción ni aprobación de Chrome Web Store. Esas comprobaciones requieren un entorno de staging y servicios/credenciales reales.
