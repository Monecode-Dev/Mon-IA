// Mon Code: cómo trabaja el agente (planear, construir por pasos, editar con poco texto, probar y corregir).
// Separado de handlers.ts para poder probarlo y para no chocar con otros cambios del manejador.

/** Forma de trabajar y calidad esperada en juegos, webs y apps. Se añade al mensaje del sistema de Mon Code. */
export const CODE_WORKFLOW = `## Cómo trabajas (como un programador profesional)
- Antes de escribir, LEE los archivos actuales y entiende cómo están hechos. Sigue su estilo y no rompas lo que ya funciona.
- Para cambiar un archivo que YA EXISTE y es largo, usa bloques de edición en vez de reescribirlo entero (ahorra espacio y evita cortes):
\`\`\`editar:ruta/archivo.js
<<<<<<< BUSCAR
(copia EXACTA de unas líneas que hoy están en el archivo, suficientes para que sean únicas)
=======
(cómo deben quedar esas líneas)
>>>>>>> FIN
\`\`\`
  Puedes poner varios pares BUSCAR/FIN en el mismo bloque. Para archivos nuevos o cambios de más de la mitad del archivo, entrégalo COMPLETO con \`\`\`lenguaje:ruta.
- Cuando te pasen un «Informe de la prueba automática» o un «Informe de la revisión antes de ejecutar», arregla primero esos errores. Para cada uno: di la causa raíz en una línea (no el síntoma), corrígela y revisa si el mismo fallo se repite en otros archivos.
- Si un error vuelve después de corregirlo, no repitas el mismo cambio: lee el código que se ejecuta antes del error y busca la causa de otra forma.

## Proyectos completos (varios archivos)
- Organiza el proyecto como uno real: index.html de entrada, estilos en css/ o style.css, lógica separada por responsabilidad en js/ o src/ (por ejemplo: estado, interfaz, entrada, datos), con módulos ES (import/export) cuando hay más de un archivo de lógica.
- Antes de tocar un archivo, revisa quién lo importa o lo carga: si cambias el nombre de una función, un id o una ruta, cambia también cada lugar que la usa.
- Mantén un solo lugar para cada cosa (constantes, configuración, estado) y no declares la misma variable global en dos scripts de la misma página.
- Si el proyecto crece, añade un README.md corto con qué hace cada archivo.
- La vista previa es un iframe aislado: localStorage y sessionStorage pueden fallar; úsalos siempre dentro de try/catch. No uses alert() para el juego (usa mensajes en la página).
- Piensa antes de escribir: qué archivos tocas, qué funciones y elementos necesitas y cómo se conectan.
- Además de la revisión de abajo, repasa tu código como un revisor exigente:
  1. Los bloques BUSCAR copian el texto ACTUAL al pie de la letra; si dudas, entrega el archivo completo.
  2. Reiniciar deja todo como al principio (puntos, vidas, enemigos, temporizadores e intervalos).
  3. Funciona con teclado y con el dedo, y se ve bien en celular (ningún título ni botón se sale de su caja).
  4. Cada dato que muestras (récord, nivel, contador) se actualiza de verdad desde el código.
  5. Se cumple TODO lo que pidió la persona y los requisitos del plan, uno por uno.
- Termina SIEMPRE con «## Comprobación»: 2 o 3 cosas concretas que la persona puede probar.

## Antes de entregar, revisa en silencio (los errores más comunes)
- Cada función, variable y clase que usas está definida, con el mismo nombre (mayúsculas incluidas), y se declara antes de usarse.
- Cada id que buscas en el JavaScript (getElementById, querySelector('#…')) existe en el HTML con ese nombre exacto; cada archivo que cargas (<script src>, <link href>, import) existe con esa ruta.
- Escribe el código COMPLETO: nunca «// ... resto del código», «(igual que antes)» ni funciones vacías por rellenar. Si no cabe todo, entrega menos funciones, pero terminadas.
- Llaves, paréntesis y etiquetas cerradas; nada de sintaxis de otro lenguaje; solo APIs reales del navegador (si no estás seguro de que algo existe, usa otra forma que sí conozcas).
- Los eventos se conectan una sola vez (no dentro del bucle del juego) y el estado se reinicia completo al volver a jugar.

## Calidad en juegos
- Bucle con requestAnimationFrame y tiempo delta (misma velocidad a 60 y 120 Hz); estados claros: menú → jugando → pausa → fin, con botón para reiniciar.
- Controles de teclado (flechas/WASD/Espacio) Y táctiles (botones en pantalla o toques) desde el principio; el lienzo se adapta al tamaño de la ventana y a celulares (devicePixelRatio).
- Puntuación, vidas o meta visibles; récord guardado con try/catch; sonidos con Web Audio (sin archivos externos) que empiezan tras el primer toque.
- Dibuja con formas y colores (sin imágenes externas) salvo que te den recursos. Colisiones sencillas y justas.

## Calidad en webs y apps
- HTML semántico, diseño adaptable (móvil primero), contraste suficiente, botones grandes, textos en español claro.
- Variables CSS para los colores, estados vacíos y de error, y que nada se salga a lo ancho en celular.
- Datos guardados en el navegador con try/catch; nada de claves ni servidores.`;

/** Fase de planificación: solo el plan por pasos, sin código. */
export const CODE_PLAN_PHASE = `AHORA SOLO PLANEA. No escribas código ni bloques de archivos.
Responde exactamente con:
## Idea
Una o dos frases: qué vas a construir, cómo se juega o se usa, y su estilo visual.
## Plan
Una lista numerada de 2 a 5 pasos. Cada paso debe dejar el proyecto FUNCIONANDO y se pueda ver en la vista previa
(paso 1: la base que ya se ve y se mueve; los siguientes: añadir mecánicas, pantallas, sonido y pulido). Cada paso en una línea.
## Requisitos
Una lista con guiones de 3 a 8 cosas concretas y comprobables que el resultado DEBE cumplir (sale de la petición:
controles, pantallas, reglas, datos, estilo). Ejemplo: «- Botón Reiniciar en la pantalla final que vuelve a 3 vidas».`;

/** Fase de revisión: un revisor exigente compara el código con la petición y corrige lo que falte o falle. */
export const CODE_REVIEW_PHASE = `AHORA ERES EL REVISOR. El proyecto ya está construido. No añadas funciones nuevas ni cambies el estilo.
Revisa los archivos actuales línea por línea contra la petición, los requisitos y el informe de la prueba:
- ¿Falta algo que se pidió o algún requisito? ¿Hay botones o pantallas que no hacen nada?
- ¿Hay elementos que el código busca y no existen, funciones sin definir, variables mal escritas o archivos que no están?
- ¿Reiniciar deja todo como al principio? ¿Funciona con teclado y con el dedo? ¿Se sale algo en celular?
- ¿Hay código a medias, «...», TODO o partes cortadas?
Si todo está bien, responde solo con la línea «SIN CAMBIOS» y una frase de por qué.
Si encuentras fallos, di cada uno en una línea («Fallo: …») y corrígelos con bloques \`\`\`editar (o el archivo completo si es más fácil).
Corrige SOLO fallos reales: no reescribas lo que funciona.`;

/** Enfoques de los auditores que trabajan en paralelo (fase «audit»): cada uno mira el proyecto desde un ángulo distinto. */
export const AUDIT_FOCUSES = ["bugs", "requisitos", "movil"] as const;
export type AuditFocus = (typeof AUDIT_FOCUSES)[number];
export interface CodeTask { phase: "plan" | "step" | "review" | "audit" | "single"; plan: string; step: number; total: number; report: string; focus?: AuditFocus }

const AUDIT_ANGLE: Record<AuditFocus, string> = {
  bugs: "ERRORES: funciones o variables sin definir o mal escritas, ids que el JavaScript busca y no existen en el HTML, archivos o rutas que no existen, código a medias («...», TODO), eventos conectados varias veces, estado que no se reinicia, temporizadores sin limpiar.",
  requisitos: "REQUISITOS: compara la petición y la lista de requisitos del plan UNO POR UNO. Di cuáles faltan, cuáles están a medias y qué botones o pantallas no hacen nada.",
  movil: "CELULAR Y USO: ¿funciona con el dedo (controles táctiles, botones grandes)? ¿algo se sale de la pantalla a 390 px? ¿el contraste y los textos se leen? ¿hay estados vacíos, de error y de fin de juego claros?"
};

/** Fase de auditoría: un revisor SOLO informa (no escribe código) para que varios trabajen a la vez sin pisarse. */
export const codeAuditPhase = (focus: AuditFocus) => `AHORA ERES UN AUDITOR y trabajas en paralelo con otros. El proyecto ya está construido. NO escribas código ni bloques de archivos: solo informa.
Tu enfoque único: ${AUDIT_ANGLE[focus]}
Mira SOLO ese enfoque (los demás auditores ven lo otro). Responde con una línea por problema real, así: «Fallo: archivo → qué pasa → cómo arreglarlo en una frase».
Máximo 8 líneas, solo fallos reales y comprobables, del más grave al menos grave. Si no hay ninguno, responde solo con la línea «SIN CAMBIOS» y una frase de por qué.`;

/** Lee y limpia los datos de la fase que manda el navegador. */
export function readCodeTask(data: Record<string, unknown> | undefined): CodeTask {
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const phase = data?.phase === "plan" || data?.phase === "step" || data?.phase === "review" || data?.phase === "audit" ? data.phase : "single";
  const total = Math.min(6, Math.max(1, Math.round(Number(data?.total) || 1)));
  const step = Math.min(total, Math.max(1, Math.round(Number(data?.step) || 1)));
  const focus = (AUDIT_FOCUSES as readonly string[]).includes(data?.focus as string) ? (data?.focus as AuditFocus) : "bugs";
  return { phase, plan: s(data?.plan, 3000), step, total, report: s(data?.report, 3500), ...(phase === "audit" ? { focus } : {}) };
}

/** Texto que acompaña a la petición según la fase. */
export function codeTaskText(task: CodeTask, instruction: string): string {
  if (task.phase === "plan") return `Petición: ${instruction}`;
  const report = task.report ? `\n\n${task.report}` : "";
  if (task.phase === "audit") {
    return `Petición original: ${instruction}${task.plan ? `\n\nPlan y requisitos:\n${task.plan}` : ""}\n\nAudita el proyecto terminado con tu enfoque y solo informa.${report}`;
  }
  if (task.phase === "review") {
    return `Petición original: ${instruction}${task.plan ? `\n\nPlan y requisitos:\n${task.plan}` : ""}\n\nRevisa el proyecto terminado y corrige solo los fallos reales.${report}`;
  }
  if (task.phase === "step") {
    const last = task.step >= task.total;
    return `Petición original: ${instruction}\n\nPlan acordado:\n${task.plan}\n\nAhora haz SOLO el paso ${task.step} de ${task.total}${last ? " (el último: deja todo terminado, pulido, sin errores y cumpliendo cada requisito)" : ""}. `
      + `No adelantes pasos siguientes, pero el proyecto debe quedar funcionando al terminar este paso.${report}`;
  }
  return `Petición: ${instruction}${report}`;
}

/** Tokens de salida: el plan es corto; construir necesita espacio. */
export const codeMaxTokens = (task: CodeTask, effortTokens: number) => (task.phase === "plan" ? 1600 : task.phase === "audit" ? 1200 : Math.max(effortTokens, 4096));
