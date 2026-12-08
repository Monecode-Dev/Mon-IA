# Integración de Mon IA 1.6.1 + mejoras 1.6.2

## Qué se hizo
- Se usó Mon IA 1.6.1 como base.
- Se incorporaron los cambios y archivos de Mon IA 1.6.2 integrada, incluyendo Arduino Local, MonLocal para Windows, documentación y mejoras de interfaz/servidor.
- Se conservó el archivo `.env.production` original sin mostrar ni modificar sus valores.
- Se creó `.env.local` para desarrollo local usando únicamente las variables públicas `VITE_FIREBASE_*` ya presentes en el `.env.production` original.
- Se combinó `.env.example` para conservar `VITE_FIREBASE_STORAGE_BUCKET` y `VITE_FUNCTIONS_REGION` del proyecto original, junto con variables locales de la versión integrada.
- No se realizó despliegue ni se modificó Firebase remoto.

## Primer arranque en Windows
1. Extrae el ZIP.
2. Abre PowerShell en la carpeta `mon-ia` (la que contiene `package.json`).
3. Ejecuta `node -v`; debe mostrar Node 22.x.
4. Ejecuta `npm ci`.
5. En una primera ventana: `npm run dev:api`.
6. En otra ventana, en la misma carpeta: `npm run dev`.
7. Abre la URL local que muestre Vite, normalmente `http://localhost:5173`.

## Inicio de sesión
- La configuración pública de Firebase queda disponible para desarrollo local mediante `.env.local`.
- En Firebase Console > Authentication > Sign-in method, activa Google si quieres iniciar sesión con Google.
- En Authentication > Settings > Authorized domains, confirma que estén los dominios que realmente usarás, por ejemplo `localhost` para desarrollo local.
- Para Vercel, configura las variables `VITE_FIREBASE_*` en Project Settings > Environment Variables y vuelve a desplegar manualmente cuando decidas hacerlo. No se ha desplegado nada.
- Si Firebase muestra otro error, revisa el mensaje exacto de la consola del navegador; no se debe adivinar la causa.

## Arduino
- Arduino Local está integrado en la app.
- Para probarlo hace falta una placa compatible conectada con cable USB de datos y completar la instalación del core de la placa desde Arduino Local/Arduino CLI.
- La guía está en `docs/ARDUINO-LOCAL.md`.
- MonLocal para Windows tiene su guía en `docs/MONLOCAL-WINDOWS.md`.

## Pruebas pendientes
La integración de archivos no demuestra por sí sola que el inicio de sesión, compilación completa, Arduino físico, Ollama o el instalador de Windows funcionen. Ejecutar `npm ci`, build y pruebas en el equipo Windows. No se hizo publicación.
