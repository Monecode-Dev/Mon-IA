# Informe 1.6.9 — «Mon IA solo conoce el título del capítulo»

## Síntoma
En la categoría personalizada «Series y capítulos» el propietario guardó un capítulo con toda la trama en **Descripción**.
Mon IA sabía que el capítulo existía (por el título), pero respondía como si no conociera su contenido.

## Causa real (no era el prompt)
Revisado punto por punto:

| # | Pregunta | Resultado antes de 1.6.9 |
|---|---|---|
| 1 | ¿Cómo se guardan categorías y registros? | Bien. Las categorías propias se guardan en `config/knowledgeCategories` y la entrada en `knowledge/{id}`, con `category` validada. **No se excluían.** |
| 2 | ¿Se conserva `description` completa? | **No.** `sanitizeEntry` la cortaba en **8.000 caracteres** sin avisar, y el panel tenía `maxLength=8000`. |
| 3 | ¿La búsqueda usa la descripción? | **No.** `searchTokensFor` (el índice de Firestore, `searchTokens`) solo tenía **nombre, alias y etiquetas**. `rankEntries` tampoco miraba la descripción. Una pregunta sobre la trama («¿quién le dio el amuleto a Mone?») **no encontraba el capítulo**, o lo puntuaba 0 y lo descartaba. |
| 4 | ¿Se excluían las categorías personalizadas? | No explícitamente, pero ningún tema (`TOPICS`) las traía: preguntar por «los capítulos» no recuperaba la categoría. |
| 5 | ¿Llegaba el contenido completo a la IA? | Solo si la ficha cabía en el presupuesto (7.000 caracteres). Si no, `buildKnowledgeContext` mandaba un **resumen de ~600 caracteres** del principio. |
| 6 | ¿Límite, indexación o recuperación? | Las tres cosas: límite de 8.000, índice sin la descripción y contexto truncado. |

El título sí llegaba siempre por el **índice de la enciclopedia** (lista de nombres que va en el prompt). Por eso Mon IA «conocía el título y nada más».

## Solución
**Almacenamiento**
- La descripción admite hasta **100.000 caracteres** (`MAX_DESCRIPTION`) en el servidor y en el panel, que ahora muestra un contador.
- Título y descripción siguen siendo campos distintos.

**Fragmentación (chunking).** `server/knowledge.ts`:
- `splitDescription` divide la descripción en fragmentos de unos 1.400 caracteres, respetando párrafos y frases.
- Cada fragmento empieza con el final del anterior (solape de unos 200 caracteres) para no perder el hilo.
- `buildChunks` crea los documentos de `knowledgeChunks/{id}__{n}`. Cada uno lleva el nombre y la categoría de su ficha, el número de fragmento y el total, y las palabras de su texto con sus singulares (`tokens`).

**Indexación.** `server/handlers.ts`:
- Al guardar una ficha se escriben sus fragmentos en la **misma transacción**, y se borran los que sobran si el texto se acorta.
- Borrar una ficha borra sus fragmentos.
- **Las fichas ya guardadas, como el capítulo del propietario, se fragmentan solas**: la primera vez que alguien chatea, `ensureChunks` las reindexa una sola vez. No hay que pulsar nada.

**Recuperación.** `retrieveFrom`:
1. Como antes, busca por nombre, alias y etiquetas, y trae el tema completo en las preguntas amplias.
2. **Nuevo:** busca **dentro del contenido**.
   - Consulta `knowledgeChunks` con las palabras de la pregunta y puntúa con `scoreChunks`.
   - Las palabras raras pesan más. Coincidir solo con el título suma poco.
   - Si la pregunta dice «principio» o «final», favorece esos fragmentos.
3. **Nuevo:** las categorías nombradas en la pregunta, incluidas las personalizadas, entran en la búsqueda («¿qué capítulos hay de la serie?»).
4. La puntuación del contenido se suma a la de la ficha (`rankEntries` / `scoreEntries`).

**Contexto.** `buildKnowledgeContext`:
- Una ficha que cabe entera llega entera.
- Una ficha larga llega como `[fragmento i/N]`: los fragmentos relevantes y sus vecinos, más el comienzo, **en el orden original**. Si falta algo, se avisa («Faltan X de N fragmentos…»).
- Si la pregunta es por el final, se empieza por el final.
- Presupuesto: 10.000 caracteres para preguntas normales (antes 7.000) y 14.000 para las amplias (antes 13.000).
- Peor caso del prompt de sistema: unos **25.800 caracteres (~6.500 tokens)**.

**Prompt (complemento, no la solución).** Una regla nueva explica qué es `[fragmento i/N]`. También le pide a la IA que relacione fichas y que diga si falta la parte preguntada, en vez de inventarla.

**Caché.** Las búsquedas guardan solo ids, y cada ficha se guarda una sola vez, con caducidad de 5 minutos. Así las descripciones largas no llenan la memoria del servidor.

## Pruebas ejecutadas

| Comando | Resultado |
|---|---|
| `npm run build` | ✅ |
| `npm run test:server` | ✅ 114/114 (17 nuevas en `server/chapters.test.ts`) |
| `npm run test:e2e` (emulador de Firestore) | ✅ 7/7 (3 nuevas en `tests/chapters.e2e.test.ts`) |
| `npm run test:rules` | ✅ 25/25 |
| `npm run test:storage-rules` | ✅ 3/3 |

**Capítulo de prueba** (`server/chapters.test.ts`): «Capítulo 1: La Grieta del Bosque Lunar», con principio, medio y final, cinco personajes y un diálogo. Se comprueba que el contexto que recibe la IA contiene:
- **principio**: «un temblor rompe las ventanas»;
- **medio, sin decir el título**: quién dio el amuleto (Abuela Trébol);
- **diálogo literal** de Zorry antes del puente;
- **detalle** de por qué descubren que Capitán Grisel miente;
- **final**: Grisel recoge un fragmento violeta;
- **relación entre capítulos**: el amuleto en el capítulo 1 (se vuelve negro) y en el 2 (susurra);
- **categoría personalizada**: «¿Qué capítulos hay de la serie?» trae los tres.

**Capítulo largo** (unos 45.000 caracteres):
- encuentra un dato enterrado en la mitad (la llave de obsidiana) sin decir el título;
- recupera el principio y el final;
- «Resume el capítulo 3» empieza por el principio y avisa de lo que falta;
- se mantiene dentro del presupuesto.

**Contra Firestore real** (`tests/chapters.e2e.test.ts`), con el flujo del panel:
- crear la categoría «Series y capítulos» y guardar dos episodios, uno largo;
- comprobar que la descripción se guardó **completa** y que hay tantos fragmentos como `chunkCount`;
- preguntar sin título (un diálogo, quién robó el catalejo), por el final y por la lista de capítulos;
- **editar** (los fragmentos se reescriben) y **borrar** (los fragmentos desaparecen);
- y una **ficha antigua sin fragmentos** (como la del propietario): se fragmenta sola y se encuentra su contenido.

Las pruebas que ya existían (canon de Clan Peluche, rangos, dominios, modo operador, biblioteca, reglas) siguen pasando sin cambios.

**Límite de lo comprobado.** Las pruebas verifican que **el contenido correcto llega a la IA**. No se pudo llamar a un modelo real desde aquí, porque las claves de los proveedores están en tu panel. La respuesta final depende del modelo, que ahora tiene el texto delante.

## Qué tiene que hacer el propietario
Nada obligatorio. Al desplegar, la primera conversación fragmenta la enciclopedia.
- Si el capítulo se guardó con una versión anterior y era **más largo de 8.000 caracteres**, esa versión ya llegó cortada a la base de datos. Pega otra vez el texto completo y guarda.
- Comprobación rápida: pregunta a Mon IA por un detalle del medio del capítulo **sin decir el título**.
