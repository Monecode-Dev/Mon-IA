# Mon IA 1.6.8: informe de la revisión del canon

Fecha: 8 de diciembre de 2026.

Esta versión une dos cosas:

- **Mi 1.6.7:** modo operador con multimedia y auditoría.
- **La versión de canon que preparó ChatGPT.** Estaba hecha sobre la **1.6.6**: si se hubiera publicado tal cual, se habrían perdido todos los cambios de la 1.6.7.

No se eliminó ninguna función. Siguen funcionando: Mon Pics, Mon Code, Arduino, la biblioteca visual, las interacciones especiales, la enciclopedia, el panel y el modo operador.

---

## 1. Informe de cambios

### Recuperación del canon (`server/knowledge.ts`, `server/handlers.ts`)

**Antes**, la IA recibía de 1 a 6 entradas sueltas por pregunta. **Ahora**, en una pregunta amplia recibe el sistema completo.

- **Temas basados en tus datos, no en listas fijas** (`TOPICS`). Una pregunta amplia («explícame todos los rangos», «los dominios», «la cosmología», «los maestros», «los monstruos»…) trae dos cosas:
  - todas las entradas de la categoría (por ejemplo, «Rangos y jerarquías»);
  - las entradas con las etiquetas del tema.

  Lo que añadas después en el panel también entra, sin tocar el código.
- **Singular y plural:** «dominios» encuentra «dominio» y «maldiciones» encuentra «maldición».
- **Tus palabras van primero.** Con ChatGPT, las expansiones de una pregunta sobre rangos ocupaban los 30 términos que admite Firestore, y un nombre como «Leopardito» se podía perder.
- **Lo que no cabe completo va resumido** (inicio de la descripción) en vez de desaparecer. Antes el contexto se cortaba de golpe en la primera entrada que no cabía.
- **Índice de la enciclopedia en el prompt:** los nombres de las 122 entradas agrupados por categoría (~2.800 caracteres). Así la IA sabe qué existe y no dice «no tengo información» de algo que sí está.
  - Se guarda en un solo documento (`config/knowledgeIndex`), que se reconstruye cada vez que guardas, borras o importas.
  - El chat lo lee con 1 lectura, guardada en memoria 5 minutos.
- **Se quitó el resumen del canon escrito dentro del código** (`CORE_CANON_CONTEXT` de ChatGPT). Tenía tres problemas:
  - duplicaba la enciclopedia;
  - se quedaría desactualizado en cuanto edites algo en el panel;
  - fijaba como canon el orden de maestros que tú mismo cuestionas.

  Ahora la única fuente es la base de datos.
- **Nuevas reglas en el prompt:**
  - explicar los sistemas completos uniendo varias entradas;
  - no decir «no lo sé» si el dato está en los fragmentos;
  - transmitir tal cual las contradicciones marcadas, sin elegir una versión.
- **Corregido:** una pregunta sobre el aspecto de un personaje con imagen ya no hace fallar la respuesta entera en modelos sin visión. Lo corregí en la 1.6.7 y se conserva.

### Errores encontrados en los cambios de ChatGPT, ya corregidos

1. **La versión no partía de la última.** Se basaba en la 1.6.6 y habría borrado el modo operador con multimedia.
2. **Se perdían etiquetas:** `sanitizeEntry` las recortaba a 20. «Rangos Kunan» tiene 21, así que se perdía la etiqueta «trabajador». Ahora admite 40 etiquetas y 20 alias.
3. **Al delta le faltaban 3 entradas** que ChatGPT sí cambió en la enciclopedia completa: `mone-telarana`, `don-ardilla` y `mone-chocolate`. El delta nuevo tiene **70** entradas, no 67.
4. **El archivo `enciclopedia-clan-peluche-2026-12-08-actualizada.json` estaba sobrescrito** con la versión nueva, así que se había perdido tu export original. Lo he restaurado.
5. **Información tuya perdida al reescribir.** La he restaurado con tu texto original:
   - **Mone:** los cuatro poderes originales «no deben fusionarse en una sola habilidad».
   - **Zorry:** «es como Mone, pero más débil».
   - **Mone Chocolate:** conoce «todas» las técnicas de curación existentes; ChatGPT puso solo «técnicas».
   - **Fundación de Clan Peluche:** ChatGPT quitó «existente desde la creación del multiverso» y se quedó solo con el año 14 d. C. He recuperado las dos afirmaciones y he marcado que **no están conciliadas**.
6. **«Los ocho maestros» no tenía relaciones**, así que la IA solo recibía 3 de las 8 fichas. Ahora está conectada con las 8 fichas, con su número de orden.
7. **El canon local (modo sin conexión) decía «Sora no existe».** Ningún dato tuyo lo dice, y en la 1.6.6 Sora estaba como PENDIENTE. Ahora dice que no hay datos confirmados sobre Sora.
8. **La «migración» de `adminKnowledgeSeed` solo corregía 6 textos exactos**, y además exigía que el campo `sources` coincidiera. Se reescribió (ver abajo).

### «Cargar / actualizar canon oficial» (panel → Enciclopedia)

`server/canon-seed.ts` contiene ahora **las 122 entradas**. Se genera desde `docs/enciclopedia-clan-peluche-1.6.7-completa.json` y una prueba comprueba que los dos coinciden. El botón hace esto:

- **Crea** las entradas que falten.
- **Actualiza** solo las que siguen con un texto oficial anterior conocido. Las reconoce por huellas SHA-256 de tu export de diciembre y de los seeds anteriores. Al actualizar:
  - **añade** alias, etiquetas y relaciones nuevas, sin quitar las tuyas;
  - **conserva** tus imágenes;
  - **respeta** las entradas que archivaste.
- **No toca** las entradas que editaste a mano. Te las enumera como «revisar».
- **Recalcula** los términos de búsqueda de toda la enciclopedia (las entradas antiguas no tenían singulares) y reconstruye el índice.
- Si lo pulsas dos veces, la segunda no cambia nada.

Además, **importar con «sobrescribir»** ya no borra las imágenes que tenía una entrada.

---

## 2. Los 7 puntos que pediste investigar

**1. Orden de los maestros e «Ice Bone».** No lo he decidido.
- Tus propias fichas (export de diciembre, escritas por ti) dicen: Mone Chocolate «5to maestro», Don Ardilla «6to maestro», Ice Mone «Octavo Maestro». Tu lista dice «…Mone chocolate, Don ardilla, Cremita y Ice Mone».
- «Ice Bone» no aparece en ningún archivo del proyecto.

Por eso lo he dejado como está en tus datos. **Confírmalo tú.** Si es al revés, cambia en el panel tres fichas: «Los ocho maestros», «Don Ardilla» y «Mone Chocolate».

**2. A1 y 1A.** Hay tres referencias:
- **«Universo A1»** dice expresamente que no se debe suponer que A1 y 1A son el mismo hasta que lo confirmes.
- **«Mone»** dice que es «originario de A1».
- **«Universo 1A»** es el universo seguro donde opera el Clan.

No las he unido. **Confirma si son el mismo universo** y edita «Universo A1».

**3. Textos antiguos «orden de rangos pendiente».** No se devuelven al chat:
- La lista que viste en `adminKnowledgeSeed` contiene textos **antiguos que hay que detectar y reemplazar**, no textos que se muestren.
- Ahora solo existen como huellas.
- Una prueba garantiza que ninguna huella coincide con el texto nuevo.
- El seed nuevo de «Rangos Kunan» tiene la escala completa.

**4. ¿Se importa todo de verdad?**
- **Desplegar el código NO cambia la base de datos.** Hay que pulsar el botón (ver instrucciones).
- Lo probé con el emulador partiendo de tu export de 68 entradas:
  - se crean 54;
  - una entrada editada a mano queda intacta y aparece en «revisar»;
  - las imágenes se conservan;
  - al final hay 122;
  - una segunda pasada no cambia nada.

**5. ¿Se recuperan los sistemas completos?** Sí, comprobado con la enciclopedia real:

| Pregunta | Entradas que llegan a la IA |
|---|---|
| Todos los rangos | 28, incluidos los 15 rangos, subniveles, estadísticas y Trabajador |
| Cosmología | 19 |
| Kunan | 15 |
| Black Flash | 12 |
| Dominios | 11 (los 6 de dominios y técnicas V) |
| Los ocho maestros | Las 8 fichas, más «Los ocho maestros» y los requisitos de maestro |

**6. Límites:**
- **Firestore:** máximo 30 términos por consulta (se respeta). Por pregunta: ≤ 60 lecturas por términos, ≤ 40 por categoría (hasta 4 categorías) y ≤ 16 relaciones. Todo se guarda en memoria 5 minutos.
  - Las preguntas repetidas no gastan más lecturas.
  - Si hay mucho tráfico de preguntas amplias distintas, vigila el cupo gratuito (50.000 lecturas al día).
- **Tamaño del prompt:** en el peor caso, unos 29.000–30.500 caracteres (**~7.600 tokens**) antes del historial.
- **Proveedores:**
  - Si uno rechaza la petición por tamaño (HTTP 413) o por contexto, se pasa al siguiente sin bloquear a ese proveedor para los demás. Solo un 429 lo pone en pausa.
  - Los modelos pequeños de Groq (6.000 tokens por minuto) no caben con preguntas amplias. Pon primero Gemini, Cerebras u OpenRouter en los modelos Mon que más se usen.
  - Respuestas del plan Gratis: tope de 1.024 tokens. Alcanza para resumir los 15 rangos, pero no para explicarlo todo con mucho detalle. Con planes mayores, o con el esfuerzo «alto», hay más margen.
- **Caché entre servidores:** un cambio en el panel se ve al instante en el servidor que lo guarda, y en los demás en ≤ 5 minutos.

**7. Contradicciones, IDs y relaciones.**

| Comprobación | Resultado |
|---|---|
| IDs duplicados | 0 |
| Relaciones rotas en la enciclopedia completa | 0 |
| Categorías | Todas válidas |

- El delta tiene 14 relaciones hacia entradas que no están en el delta pero **sí en tu base de datos**, así que no hay problema.
- **Todo está marcado como CANON.** ChatGPT afirma que los datos nuevos salen de tus explicaciones, pero no puedo comprobarlo. Revisa en especial las entradas que ya avisan de dudas:
  - `transferencia-de-poderes` (recuperación del poder si muere el receptor);
  - `mone-oscuro` (¿más poderoso que Mone?);
  - `fundacion-clan-peluche`;
  - `los-ocho-maestros`: «el primer maestro fue de grado Dios» frente a Mone, que es el primer maestro y Calamidad Alto ++. Lo he marcado como sin conciliar;
  - `expansion-de-dominio`, `subniveles-rangos`, `estadisticas-evaluacion-kunan`, `cosmoversos-rama` y `viajes-temporales` (tienen partes sin definir).

---

## 3. Pruebas

Todas se ejecutaron el 8 de diciembre de 2026 en este entorno.

| Prueba | Resultado |
|---|---|
| `npm ci` (instalación limpia) | ✅ correcto |
| `npm run build` (TypeScript del cliente y del servidor + Vite) | ✅ sin errores |
| `npm run test:server` | ✅ **97/97** |
| `npm run test:rules` (emulador de Firestore) | ✅ **25/25** |
| `npm run test:storage-rules` (emulador de Storage) | ✅ **3/3** |
| `npm run test:e2e` (emulador): modo operador con multimedia | ✅ 1/1 |
| `npm run test:e2e` (emulador): migración del canon desde tu export de 68 entradas + recuperación con consultas reales + importación del delta | ✅ 1/1 |

**Fallidas:** ninguna.

Durante el trabajo falló dos veces **una prueba mía**, no el código: el nombre esperado de un rango y el número de imágenes de Mone. Las corregí.

### No probado

- Tu proyecto real de Firebase y Vercel.
- Respuestas reales de los proveedores de IA: ¿explica bien el modelo con este contexto? Las pruebas comprueban que **le llega** la información correcta, no cómo la redacta.
- MonLocal y Arduino en Windows real: siguen como prototipo.

---

## 4. Cómo actualizar Firebase y Vercel

1. **Publica el código.** Sube el contenido del ZIP a tu repositorio, o súbelo a Vercel.
   - No necesitas variables nuevas. `VITE_FIREBASE_STORAGE_BUCKET` es opcional, para adjuntos grandes.
2. **Sube las reglas** desde la carpeta del proyecto:
   ```bash
   firebase deploy --only firestore:rules,storage
   ```
   Si no tienes el plan Blaze, usa solo `--only firestore:rules`.
3. **Carga el canon.** Abre Mon IA → `//adminMon//` → **Enciclopedia** → **«Cargar / actualizar canon oficial»**. Espera el mensaje, que dirá algo como: «Canon 122 entradas: 54 creadas, N actualizadas…».
4. **Si aparece «revisar: …»**, son entradas que editaste a mano. Elige una de estas dos opciones:
   - edítalas en el panel; o
   - para aceptar las versiones nuevas: **Importar JSON** → `docs/enciclopedia-clan-peluche-1.6.7-delta.json` → modo **sobrescribir**. Tus imágenes no se pierden.
5. **Pruébalo en el chat:**
   - «Explícame todos los rangos»
   - «¿Cómo funciona Black Flash?»
   - «Háblame de los dominios»
   - «¿Quiénes son los ocho maestros?»
6. **Confirma los puntos 1 y 2** (orden de los maestros y A1/1A) y corrígelos en el panel si hace falta. El índice se actualiza solo.
