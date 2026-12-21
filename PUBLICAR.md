# Publicar Mon IA GRATIS (Vercel Hobby + Firebase sin tarjeta)

- **Vercel (gratis):** la página **y** el servidor de la IA (carpeta `api/`).
- **Firebase plan Spark (gratis, sin tarjeta):** solo inicio de sesión (Authentication) y base de datos (Firestore).
- No se usan Cloud Functions ni Storage (pedían el plan Blaze). La foto de perfil es la de Google.

## 1. Firebase (console.firebase.google.com → mon-ia-7fa1e)
1. **Authentication** → Comenzar → activa **Google** y también **Anónimo** (para que se pueda chatear sin cuenta: 10 mensajes).
2. Authentication → **Configuración → Dominios autorizados** → agrega tu dirección de Vercel sin `https://` (ej. `mon-ia-abc.vercel.app`).
3. **Firestore Database** → Crear base de datos → edición Standard → ubicación `us-central1` → modo producción.
4. **Reglas:** Firestore → pestaña **Reglas** → borra todo, pega el contenido del archivo `firestore.rules` → **Publicar**.
5. **Clave del servidor:** ⚙️ Configuración del proyecto → **Cuentas de servicio** → **Generar nueva clave privada** → se descarga un archivo `.json`. **No lo compartas con nadie.**

## 2. Vercel (tu proyecto → Settings → Environment Variables)

**No copies las seis variables `VITE_FIREBASE_*` de `.env.production` a Vercel.** Ese archivo conserva la configuración pública del cliente Firebase y viaja en el repositorio para que Vite la lea durante el build. En Vercel solo van las credenciales privadas que necesita el backend (por ejemplo, `FIREBASE_SERVICE_ACCOUNT` y claves privadas de proveedores); nunca pongas esas claves en `.env.production` ni en variables `VITE_*`.
Agrega estas variables y luego **Redeploy** (Deployments → ⋯ → Redeploy):

| Variable | Valor |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | **obligatoria**: todo el contenido del archivo `.json` del paso 1.5 (ábrelo con el Bloc de notas y copia todo) |
| `MON_ADMIN_BOOTSTRAP_UID` | **obligatoria**: tu UID (varios: `UID1,UID2`) |
| `MON_ADMIN_PHRASE` | opcional desde v1.6: también puedes ponerla en el panel |
| `GEMINI_API_KEY`, `MISTRAL_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `SAMBANOVA_API_KEY`, `OPENROUTER_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN` | **opcionales desde v1.6**: pégalas en el panel → «Manual y instalación» → «Claves de API» y funcionan al momento, sin Redeploy. Si una está en Vercel y en el panel, manda la de Vercel. |

Si subiste una versión anterior, vuelve a subir esta (v1.6): incluye el servidor, el modo sin cuenta, las imágenes, el logo nuevo y la personalización.

## 3. Hacerte administrador
1. Entra a tu página, inicia sesión con Google → **Configuración → Cuenta** → copia tu **UID**.
2. En Vercel agrega la variable `MON_ADMIN_BOOTSTRAP_UID` = tu UID → **Redeploy**. Para varios creadores, separa los UIDs con comas: `UID1,UID2`.
3. En la página: Configuración → Cuenta → «¿Eres el creador?» → **Activar administrador**. Aparece un punto casi invisible arriba a la derecha: tu panel.
4. Para nombrar otro administrador sin hacerlo creador: panel → **Usuarios** → busca su correo → **Hacer administrador** (esa persona debe cerrar sesión y volver a entrar).

## 4. Encender la IA (en el panel)
1. **Manual y instalación → Claves de API** → pega la clave de Gemini o Mistral y guárdala. Para Mistral usa una cuenta y clave cuyo uso esté confirmado como gratuito y sin facturación.
2. **Proveedores IA** → **Actualizar catálogo de proveedores** → en Gemini o Mistral revisa y guarda los límites reales de la consola, confirma el nivel gratuito y pulsa **Verificar clave y modelos**. El proveedor queda apagado hasta que completes esos controles.
3. **Modelos Mon** → conecta **los 9 modelos** (empezando por **Mon-5.5**) al modelo verificado que prefieras → Guardar asignación. Activa «Visión probada» solo para modelos que hayas comprobado que aceptan imágenes.
4. **Juegos** → carga tus juegos.

Para añadir a una familia, el titular puede pegar el UID o el Gmail asociado a cada cuenta en **Planes → Plan Familiar**. Las cuentas invitadas deben haber iniciado sesión en Mon IA y no tener un plan individual activo.

## Si algo falla
- Botón de Google da error → falta el paso 1.2.
- «No se pudo conectar con el servidor» / error interno → falta `FIREBASE_SERVICE_ACCOUNT` o no hiciste Redeploy.
- «El modelo Mon-5.5 no tiene un proveedor…» → paso 4.2.
- El panel no carga conversaciones o consumo → Firestore pide crear un índice: el error de la consola del navegador trae un enlace; ábrelo y pulsa Crear.
- Límite gratuito de Firestore: unas 50 000 lecturas al día. Para empezar alcanza de sobra.

## Mon Code y Mon Pics
- **Mon Code** (planes Coding y Max): la IA programa páginas, apps y juegos en un solo archivo HTML y se ven funcionando al momento. La vista previa corre aislada (no puede leer la sesión). Conecta **Mon-6.8-Code** (y Mon-9.8-code, Mon-7.7) en «Modelos Mon».
- **Mon Pics**: crea imágenes con Cloudflare Workers AI (FLUX). El plan gratis de Cloudflare da 10 000 «neuronas» al día (~150 imágenes). Tope global: variable `MON_IMAGES_PER_DAY` (por defecto 150). Imágenes por plan: panel → Consumo → Imágenes/día.
- **Mon-2.4-Picture** (plan Pro): conéctalo a un modelo de Gemini «flash» (entiende fotos).

## Enciclopedia de Clan Peluche (v1.1)
1. **Firebase → Firestore → Reglas:** pega el archivo `firestore.rules` de esta versión y pulsa **Publicar** (hay reglas nuevas para la enciclopedia).
2. Panel → **Enciclopedia** → **Importar canon inicial**: crea las 24 entradas confirmadas (Mone, Zorry, Clan Peluche…). Nunca sobrescribe lo que ya exista.
3. Solo los **creadores** (UIDs de `MON_ADMIN_BOOTSTRAP_UID`) pueden cambiar el canon. Otros administradores pueden verlo.
4. **//learn//** (o ///Learn-New///) en el chat: el propietario ve una propuesta editable y la guarda como canon o teoría; los usuarios solo proponen.
5. Imágenes de la enciclopedia: Firebase Storage pide el plan Blaze (con tarjeta), así que cada imagen se guarda **comprimida en su propio documento** de Firestore (máx. ~260 KB, 12 por entrada).

## Novedades v1.2–v1.3 (sin pasos extra salvo las reglas)
- **Pega otra vez `firestore.rules`** en Firebase (hay reglas nuevas para stickers, IA propias y proyectos de Mon Code).
- **Comandos con /** en el chat (escribe `/ayuda`): se ejecutan en tu dispositivo y no se envían a la IA.
- **Mon Stickys**: stickers con fondo transparente y GIF animados (usa el cupo de imágenes de Mon Pics; con tus fotos no hay límite).
- **Sandbox de IA**: cada persona crea sus IA (Gratis 3, Pro 15, Coding 25, Max 50) sobre los modelos Mon.
- **Mon Pics**: adjunta una foto para transformarla (Cloudflare, mismo cupo).
- **Archivos en el chat**: la IA entrega archivos descargables y ZIP; cualquier respuesta se exporta a PDF, Word, PowerPoint, Markdown, texto y (si hay tabla) Excel o CSV.
- **Mon Code profesional**: proyectos guardados en tu cuenta, explorador, editor con colores, vista previa movible, consola, historial, ZIP. El agente (Coding y Max) propone cambios que tú apruebas y corrige errores de la consola.

## Novedades v1.4
- **Pega otra vez `firestore.rules`** (reglas nuevas para apps publicadas).
- **Editor de Mon Pics**: toca una imagen → ajustes, 12 filtros, recortes para TikTok/Reels/YouTube/Instagram, girar, voltear, texto; pestaña **IA**: pinta una zona y la IA cambia solo esa parte (o toda la imagen). Guardar copia no gasta cupo.
- **20 estilos** para crear imágenes y botón de idea al azar.
- **Artefactos**: cuando la IA crea una app o juego, se ve funcionando en el chat; se abre en Mon Code o se publica.
- **Apps instalables**: «Publicar» (en Mon Code o en un artefacto) da un enlace `/a/…` que cualquiera puede abrir e **instalar** (celular o computadora). La app corre aislada y no puede ver la cuenta de nadie. Límite: Gratis 3, Pro 15, Coding 40, Max 100.

## Novedades v1.5 — PWA con ícono propio (sin pasos extra)
- Al **Publicar** (Mon Code o artefacto) eliges el **ícono** (emoji, letra o imagen) y el color: la app instalada ya no lleva el ícono de Mon IA.
- **Descargar como PWA (.zip)**: carpeta lista con manifiesto, service worker (funciona sin internet), íconos PNG (192, 512, maskable y Apple) y un LEEME con cómo subirla gratis a Netlify Drop, Vercel o GitHub Pages e instalarla.

## Novedades v1.6 — Panel completo sin volver a desplegar
1. **Una sola vez:** Firebase → Firestore → Reglas → pega el `firestore.rules` nuevo → **Publicar** (agrega `config/public` y `secrets`). Desde ahora también puedes copiarlas desde el panel.
2. Escribe `//adminMon//` en el chat: te pide la frase una vez y abre el panel. En ese dispositivo no la vuelve a pedir por 30 días («Olvidar este dispositivo» lo quita).
3. Pestaña **Manual y instalación**: estado en vivo, **Claves de API** (pega y guarda; nadie puede leerlas desde el navegador, solo ves los últimos 4 caracteres), variables de Vercel para copiar, reglas e índices de Firebase para copiar, esta guía y tus notas privadas.
4. Pestaña **Configuración**: aviso para todos, modo mantenimiento, encender/apagar Mon Pics, Mon Stickys, agente de Mon Code y publicar apps, tope global de imágenes, invitados y sugerencias del chat. Se aplica en menos de 30 s.
5. Pestaña **Apps publicadas**: ver y quitar apps de los usuarios.
6. Solo los creadores (`MON_ADMIN_BOOTSTRAP_UID`) pueden cambiar claves; los demás administradores solo las ven como «guardada/falta».

## Plan Familiar y consumo visible
- En **Planes** el titular puede enviar una solicitud familiar con el plan elegido y hasta 3 UID adicionales (4 cuentas en total). Los UID invitados deben haber iniciado sesión antes y no tener otro plan individual activo.
- El pago familiar es una sola solicitud por el precio mensual del plan elegido. Al confirmar el pago, mensajes diarios/semanales e imágenes usan el mismo límite compartido; cada integrante ve el consumo actualizado.
- El indicador circular de consumo abre directamente el panel **Uso y contexto**. Allí se ven los límites diarios/semanales, imágenes y una estimación textual del chat; esa estimación no es la ventana real del modelo ni el límite del proveedor.
- Para asignar un Plan Familiar a una sola cuenta sin integrantes, abre **Panel → Usuarios**, elige el nivel y los días, busca la cuenta y pulsa **Asignar Plan Familiar**. No reemplaza grupos familiares activos con integrantes; la acción queda auditada.
- No requiere cambios adicionales en las reglas de Firestore; el backend crea y valida los grupos. La membresía dura lo mismo que el plan confirmado.
- El indicador circular de uso está en la barra superior y junto al micrófono. La personalización incluye fondos de cuadrícula neón y bordes neón.
- Mon IA ya permite descargar respuestas como texto/Markdown/PDF/Word/PowerPoint y archivos estructurados; los bloques de archivos pueden descargarse individualmente o como ZIP. Los archivos MP3 se narran al descargarlos y requieren el modo Nube.
