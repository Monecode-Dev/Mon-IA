# IA dentro de las apps de Mon Code (window.MonIA)

Las apps y juegos que crea Mon Code pueden tener IA (un NPC que habla, un chatbot, pistas…) usando los modelos de Mon IA, **sin claves en el código**.

## Cómo funciona
1. Si el pedido al agente lleva IA, Mon Code pregunta qué modelo usar. Solo ofrece los modelos del plan de la persona (menos Mon-2.4-Picture). El modelo se guarda por proyecto en el servidor (`codeAiModels/{uid}`) y se puede cambiar en la barra de la vista previa («IA del proyecto»).
2. La app usa `await MonIA.ask(texto, { system })` o `MonIA.chat({ system, messages, maxTokens, onText })`.
3. La app corre en un marco aislado. `window.MonIA` solo manda un mensaje (`postMessage`) a la página de Mon IA que la contiene; esa página llama a `POST /api/appAI`. La app nunca ve sesiones ni claves.

## Quién paga
- **Vista previa de Mon Code:** quien la usa (su sesión), con el modelo del proyecto.
- **App publicada (`/a/{id}`):** su creador, con el modelo y el tope diario elegidos al publicar (`publishedApps/{id}.aiModel` y `aiDailyCap`, 50 por defecto y nunca más que su límite diario ni que 2000). Cada visitante puede pedir hasta 30 respuestas al día por app (`appAiUsage/…`).
- Cada respuesta cuenta como **1 mensaje** del plan (igual que el chat) y no pasa de los tokens por respuesta del plan. Si la IA falla, el mensaje se devuelve.
- Si el creador baja de plan y ya no tiene el modelo, la IA de la app se pausa con un aviso.
- En la PWA descargada (.zip) `window.MonIA` no existe: la app debe mostrar «La IA solo funciona dentro de Mon IA».

## Apagarla
Panel de administración → Configuración → «IA dentro de las apps de Mon Code» (`config/public.apps.ai`).

## Pruebas
`server/appai.test.ts`, `server/appbridge.test.ts` y `tests/appai.e2e.test.ts` (emulador de Firestore, en `npm run test:e2e`).
