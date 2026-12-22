# Corrección de Mon Pulse — 1.9.11

## Cambios

- Migración de la búsqueda web desde los modelos Gemini 2.5 a `gemini-3.8-flash`, con respaldo `gemini-3.5-flash-lite`.
- Las configuraciones existentes con Gemini 2.0/2.5 se normalizan a los modelos actuales en servidor y cliente.
- La búsqueda distingue entre clave ausente, clave sin permisos, cuota diaria, límite del proveedor, modelo no disponible y ausencia de resultados.
- La cuota global de búsquedas se reserva antes de llamar al proveedor y se devuelve si la llamada falla antes de ser aceptada.
- El mensaje reservado al usuario se devuelve cuando una búsqueda falla.
- Mon Pulse ofrece un botón de reintento cuando el error es recuperable.
- Se añadieron pruebas unitarias para selección de modelos, fallback, diagnóstico seguro y parsing de fuentes.

## Configuración requerida

Mon Pulse necesita `GEMINI_API_KEY` disponible en los secretos del servidor o en Proveedores IA del panel. Esta clave es privada y nunca debe colocarse en variables `VITE_*` ni en `.env.production`. El archivo `.env.production` sigue reservado a la configuración pública Firebase ya existente.

## Verificación

- `node --test monlocal/terminal.test.cjs`
- `node --test monchrome/service-worker.test.cjs`
- `vitest run --dir server` (en GitHub Actions, después de `npm ci`)
- `npm run build` (pendiente de ejecutarse en un runner con dependencias completas).
