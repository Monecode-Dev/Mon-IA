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

## Reglas del proyecto y proyectos grandes
- Si el proyecto tiene MONCODE.md, AGENTS.md o archivos en .moncode/, léelos PRIMERO: son las reglas de la persona para este proyecto (estilo, comandos, qué no tocar). Síguelas en todo lo que hagas, salvo que pidan algo inseguro. Si descubres algo duradero del proyecto (cómo se ejecuta, una decisión importante) y MONCODE.md ya existe, añádelo en una línea con un bloque \`\`\`editar.
- En proyectos grandes NO te llegan todos los archivos completos: te llega un «Mapa del proyecto» con los demás (ruta, tamaño y qué definen). Si para hacer bien el trabajo necesitas leer alguno, responde SOLO con líneas «LEER: ruta/archivo.ext» (máximo 8), sin código ni explicación, y te los mando completos. No inventes cómo es un archivo que no viste: pídelo.
- Nunca entregues COMPLETO un archivo del mapa que no leíste (borrarías lo que no conoces): pide leerlo o cámbialo con bloques \`\`\`editar.

## Proyectos completos (varios archivos)
- Organiza el proyecto como uno real: index.html de entrada, estilos en css/ o style.css, lógica separada por responsabilidad en js/ o src/ (por ejemplo: estado, interfaz, entrada, datos), con módulos ES (import/export) cuando hay más de un archivo de lógica.
- Antes de tocar un archivo, revisa quién lo importa o lo carga: si cambias el nombre de una función, un id o una ruta, cambia también cada lugar que la usa.
- Mantén un solo lugar para cada cosa (constantes, configuración, estado) y no declares la misma variable global en dos scripts de la misma página.
- Si el proyecto crece, añade un README.md corto con qué hace cada archivo.
- Si la app maneja datos de la persona (tareas, notas, listas, puntajes, ajustes), guárdalos en localStorage al cambiar y cárgalos al abrir, para que sigan ahí al recargar: la vista previa de Mon Code los conserva por proyecto. Usa localStorage dentro de try/catch (fuera de Mon Code puede fallar). No uses alert() para el juego (usa mensajes en la página).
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

// ───────────── Lenguaje del proyecto (Python, Rust, Arduino, Raspberry Pi…) ─────────────
export const CODE_LANGS = ["web", "python", "rust", "c", "cpp", "java", "go", "node", "typescript", "csharp", "ruby", "php", "lua", "bash", "swift", "haskell",
  "kotlin", "dart", "arduino", "esp32", "raspberrypi", "micropython"] as const;
export type CodeLang = (typeof CODE_LANGS)[number];
export const readCodeLang = (v: unknown): CodeLang => ((CODE_LANGS as readonly string[]).includes(v as string) ? (v as CodeLang) : "web");

const RUNS_HERE = `- Mon Code prueba el proyecto en un servidor aislado: compila y ejecuta el archivo principal (unos 10 segundos como máximo), SIN internet, SIN instalar paquetes y con la «Entrada» que escriba la persona como entrada estándar. Para que la prueba sirva:
  · Usa la biblioteca estándar para todo lo que se pueda. Si de verdad necesitas una biblioteca externa, decláralo en su archivo (requirements.txt, Cargo.toml…) y avisa que la prueba aquí fallará por eso y que se ejecuta en su computadora.
  · El programa debe TERMINAR solo. Si lee datos, maneja que la entrada se acabe (EOF) sin romperse, y si es interactivo, que con la entrada vacía muestre un ejemplo o un menú y termine.
  · Muestra en la salida lo que hace (mensajes claros en español) para que la prueba se pueda comprobar.
- Incluye un README.md corto: qué hace, qué hay que instalar y los comandos exactos para ejecutarlo en su computadora.
- Cuando te pasen un «Informe de la ejecución», léelo como lo haría un programador: primero los errores de compilación (archivo:línea), luego los errores al ejecutar y por último si la salida es la esperada.`;

const BOARD = `- No puedes subir el programa a la placa desde aquí. Mon Code lo prueba con un SIMULADOR (reloj acelerado: delay/sleep no esperan de verdad; corta a los 12 s simulados) que registra los pines con líneas «⚡». Las entradas se simulan: un botón o sensor digital se activa de 2,0 a 2,4 s cada 5 s, las lecturas analógicas oscilan y la «Entrada» llega por Serial/input(). Usa esos registros para comprobar la lógica.
- Al principio del archivo principal, en un comentario, pon la conexión de cada pin (pin → componente, con resistencias) y en el README la lista de materiales, el diagrama de conexiones en texto y cómo subirlo a la placa paso a paso.
- Seguridad eléctrica: resistencia en serie para cada LED (220–330 Ω), nunca alimentes motores o servos grandes desde un pin (usa driver y fuente externa con GND común), 3,3 V en ESP32/Pico/Raspberry Pi (no les metas 5 V a los pines).`;

const GUIDES: Record<CodeLang, string> = {
  web: "",
  python: `Python 3. Archivo principal: main.py (con if __name__ == "__main__": main()). Módulos propios en la misma carpeta (import utils). Tipos (type hints) y funciones pequeñas. input() dentro de try/except EOFError.\n${RUNS_HERE}`,
  rust: `Rust (edición 2021) como proyecto de Cargo: Cargo.toml y src/main.rs; módulos en src/nombre.rs con «mod nombre;». Maneja errores con Result y ?, sin unwrap() donde el usuario pueda causar el fallo. Añade pruebas con #[cfg(test)] cuando ayuden (se ejecutan con cargo test en su compu). Para la prueba de aquí, solo la biblioteca estándar.\n${RUNS_HERE}`,
  c: `C (C17). Archivo principal: main.c; otras partes en archivo.c + archivo.h en la misma carpeta. Comprueba el resultado de scanf/malloc, libera la memoria y no uses gets ni conio.h/windows.h (debe compilar con gcc en Linux, Mac y Windows).\n${RUNS_HERE}`,
  cpp: `C++ (C++20). Archivo principal: main.cpp; clases en archivo.hpp + archivo.cpp en la misma carpeta. Usa la biblioteca estándar (vector, string, unique_ptr, algoritmos), RAII y const; sin conio.h ni windows.h (debe compilar con g++ en Linux, Mac y Windows). Si el proyecto crece, añade un CMakeLists.txt.\n${RUNS_HERE}`,
  java: `Java 17+. Archivo principal: Main.java con «public class Main» y su main. Las demás clases van en su propio archivo .java en la MISMA carpeta y SIN «package» (así compila con javac *.java).\n${RUNS_HERE}`,
  go: `Go. go.mod (module con nombre corto) y main.go con «package main»; otros archivos del mismo paquete en la misma carpeta. Maneja cada error (if err != nil). Solo la biblioteca estándar para la prueba.\n${RUNS_HERE}`,
  node: `JavaScript con Node.js (sin navegador: no hay document ni window). Archivo principal: index.js; módulos propios con require/module.exports (o import/export con "type": "module" en package.json). Solo módulos incluidos en Node (node:fs, node:readline…) para la prueba.\n${RUNS_HERE}`,
  typescript: `TypeScript para Node.js. Archivo principal: main.ts, con tipos estrictos. Sin paquetes de npm para la prueba (solo los módulos de Node).\n${RUNS_HERE}`,
  csharp: `C# (.NET 8). Archivo principal: Program.cs (instrucciones de nivel superior o una clase con Main). Otras clases en sus propios archivos.\n${RUNS_HERE}`,
  ruby: `Ruby 3. Archivo principal: main.rb; otros archivos con require_relative.\n${RUNS_HERE}`,
  php: `PHP 8 en la línea de comandos (sin servidor web). Archivo principal: index.php; otros con require_once __DIR__ . '/archivo.php'.\n${RUNS_HERE}`,
  lua: `Lua 5.4. Archivo principal: main.lua; módulos con require("modulo").\n${RUNS_HERE}`,
  bash: `Bash. Archivo principal: script.sh con #!/usr/bin/env bash y set -euo pipefail. Nada que borre o cambie archivos fuera de la carpeta del proyecto.\n${RUNS_HERE}`,
  swift: `Swift 5+. Archivo principal: main.swift. Este lenguaje NO se puede ejecutar en Mon Code ahora: revisa el código con mucho cuidado y explica en el README cómo ejecutarlo (swift main.swift).`,
  haskell: `Haskell (GHC). Archivo principal: Main.hs con module Main where y main :: IO ().\n${RUNS_HERE}`,
  kotlin: `Kotlin. Archivo principal: Main.kt con fun main(). Este lenguaje NO se puede ejecutar en Mon Code: revisa el código con mucho cuidado (tipos, nulos, imports) y explica en el README cómo compilarlo y ejecutarlo en su computadora.`,
  dart: `Dart / Flutter. Archivo principal: lib/main.dart (y pubspec.yaml). Este lenguaje NO se puede ejecutar en Mon Code: revisa el código con mucho cuidado y explica en el README cómo ejecutarlo (dart run o flutter run).`,
  arduino: `Arduino (C++ de Arduino) para placas como UNO R3, Nano o Mega. El sketch va en una carpeta con su mismo nombre (sketch/sketch.ino); otras pestañas .ino, .h o .cpp en esa carpeta. setup() y loop(); para que responda a botones y sensores usa millis() en vez de delay() largos. Serial.begin(9600) con mensajes claros para el monitor serial. Recuerda los límites del UNO (2 KB de RAM: usa F("texto") en Serial.print de textos largos y evita String enormes).
Librerías: el simulador incluye Servo, Wire, SPI, EEPROM, LiquidCrystal, LiquidCrystal_I2C y DHT; cualquier otra no compila en la simulación (avísalo y di en el README cuál instalar en el Arduino IDE).
${BOARD}`,
  esp32: `ESP32 / ESP8266 con el núcleo de Arduino (C++). El sketch va en sketch/sketch.ino. Pines por número de GPIO; 3,3 V. WiFi con WiFi.h: el nombre y la contraseña de la red como constantes al principio con valores de ejemplo ("TU_RED", "TU_CLAVE"), nunca datos reales. Evita bloquear loop(): usa millis().
Librerías: el simulador incluye WiFi (simulado), Servo, Wire, SPI, EEPROM, LiquidCrystal_I2C y DHT; cualquier otra no compila en la simulación (avísalo y di en el README cuál instalar).
${BOARD}`,
  raspberrypi: `Raspberry Pi con Python 3. Archivo principal: main.py. Prefiere gpiozero (numeración BCM: LED(17), Button(2)…); RPi.GPIO también vale (GPIO.setmode(GPIO.BCM) y GPIO.cleanup() al terminar, con try/finally). Para esperar eventos usa signal.pause() o un bucle con sleep. Si usa cámara (picamera2), I2C u otros módulos, explícalo en el README (no se simulan).
${BOARD}
${RUNS_HERE}`,
  micropython: `MicroPython para Raspberry Pi Pico / Pico W o ESP32. Archivo principal: main.py (se ejecuta solo al encender la placa). Usa machine (Pin, PWM, ADC, I2C), time.sleep / time.sleep_ms y, en la Pico, Pin("LED", Pin.OUT) para el LED integrado. En el README explica cómo copiarlo con Thonny.
${BOARD}
${RUNS_HERE}`
};

/** Sección «Lenguaje del proyecto» del mensaje del sistema. Vacía para webs (el resto del mensaje ya habla de webs). */
export function langGuide(lang: CodeLang, main = ""): string {
  if (lang === "web") return "";
  const m = main && /^[\w./-]{1,120}$/.test(main) ? ` Archivo principal actual: ${main}.` : "";
  return `## Lenguaje del proyecto\nEste proyecto NO es una página web: no hay vista previa ni navegador (ignora lo de index.html, iframe, controles táctiles y celular de las otras secciones).${m}\n${GUIDES[lang]}`;
}
/** Nota para la fase de planificación en proyectos que no son web. */
export const langPlanNote = (lang: CodeLang) => (lang === "web" ? "" : "\nEn este proyecto «funcionando» significa que compila y se ejecuta mostrando su salida (en placas: que el simulador muestra lo que harían los pines). Los pasos y requisitos deben poder comprobarse con esa salida.");

/** Texto del «Mapa del proyecto»: archivos que existen pero no van completos en esta llamada (proyectos grandes). */
export function projectMapText(raw: unknown): string {
  const map = typeof raw === "string" ? raw.trim().slice(0, 16_000) : "";
  return map ? `Mapa del proyecto: estos archivos TAMBIÉN existen, pero no van completos en este mensaje. Si necesitas alguno, pídelo con «LEER: ruta».\n${map}\n\n` : "";
}
