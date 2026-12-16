// Mon Code en casi cualquier lenguaje: catálogo de lenguajes y placas, detección del lenguaje del proyecto,
// plantillas para empezar y cómo ejecutarlo en tu propia computadora. Todo puro (sin React ni Firebase) para probarlo.

/** Cómo se prueba un proyecto dentro de Mon Code. */
export type Runner =
  /** vista previa en el navegador (HTML, CSS, JS) */ "web"
  /** se compila y ejecuta en el servidor de compilación (salida de texto) */ | "cloud"
  /** placa (Arduino, Raspberry Pi, ESP32, Pico): simulación en la nube + instrucciones para la placa real */ | "board"
  /** no se puede ejecutar aquí: solo revisión del código e instrucciones */ | "none";

export interface LangInfo {
  id: string; name: string; runner: Runner;
  /** extensiones de sus archivos de código */ exts: string[];
  /** archivo principal por defecto */ main: string;
  /** cómo se ejecuta en tu computadora (comandos para la terminal) */ local: string[];
  /** lo que hay que instalar para ejecutarlo en tu computadora */ install: string;
  /** frase corta sobre cómo lo prueba Mon Code */ note: string;
}

export const LANGS: LangInfo[] = [
  { id: "web", name: "Web (HTML, CSS y JavaScript)", runner: "web", exts: ["html", "htm", "css", "js", "mjs", "jsx", "ts", "tsx"], main: "index.html", local: ["Abre index.html en el navegador"], install: "Nada: solo un navegador.", note: "Vista previa en vivo, con prueba automática y capturas." },
  { id: "python", name: "Python", runner: "cloud", exts: ["py"], main: "main.py", local: ["python main.py"], install: "Python 3 (python.org). En Windows marca «Add Python to PATH».", note: "Se ejecuta en un servidor de pruebas: ves la salida, los errores y puedes darle datos de entrada." },
  { id: "rust", name: "Rust", runner: "cloud", exts: ["rs"], main: "src/main.rs", local: ["cargo run"], install: "Rust con rustup (rustup.rs).", note: "Se compila y ejecuta en un servidor de pruebas (solo la biblioteca estándar; los crates externos se prueban en tu compu)." },
  { id: "c", name: "C", runner: "cloud", exts: ["c", "h"], main: "main.c", local: ["gcc *.c -o programa", "./programa"], install: "Un compilador de C: gcc (Linux), Xcode Command Line Tools (Mac) o MSYS2/MinGW (Windows).", note: "Se compila con gcc y se ejecuta en un servidor de pruebas." },
  { id: "cpp", name: "C++", runner: "cloud", exts: ["cpp", "cc", "cxx", "hpp", "hh", "h"], main: "main.cpp", local: ["g++ -std=c++20 *.cpp -o programa", "./programa"], install: "Un compilador de C++: g++ (Linux), Xcode Command Line Tools (Mac) o MSYS2/MinGW (Windows).", note: "Se compila con g++ y se ejecuta en un servidor de pruebas." },
  { id: "java", name: "Java", runner: "cloud", exts: ["java"], main: "Main.java", local: ["javac *.java", "java Main"], install: "Un JDK 17 o más nuevo (adoptium.net).", note: "Se compila y ejecuta en un servidor de pruebas." },
  { id: "go", name: "Go", runner: "cloud", exts: ["go"], main: "main.go", local: ["go run ."], install: "Go (go.dev/dl).", note: "Se compila y ejecuta en un servidor de pruebas (solo la biblioteca estándar)." },
  { id: "node", name: "JavaScript (Node.js)", runner: "cloud", exts: ["js", "mjs", "cjs"], main: "index.js", local: ["node index.js"], install: "Node.js LTS (nodejs.org).", note: "Se ejecuta con Node.js en un servidor de pruebas." },
  { id: "typescript", name: "TypeScript (Node.js)", runner: "cloud", exts: ["ts"], main: "main.ts", local: ["npx tsx main.ts"], install: "Node.js LTS (nodejs.org).", note: "Se compila y ejecuta en un servidor de pruebas." },
  { id: "csharp", name: "C#", runner: "cloud", exts: ["cs"], main: "Program.cs", local: ["dotnet run"], install: ".NET SDK (dotnet.microsoft.com).", note: "Se compila y ejecuta en un servidor de pruebas." },
  { id: "ruby", name: "Ruby", runner: "cloud", exts: ["rb"], main: "main.rb", local: ["ruby main.rb"], install: "Ruby (ruby-lang.org).", note: "Se ejecuta en un servidor de pruebas." },
  { id: "php", name: "PHP", runner: "cloud", exts: ["php"], main: "index.php", local: ["php index.php"], install: "PHP 8 (php.net).", note: "Se ejecuta en un servidor de pruebas (salida de texto)." },
  { id: "lua", name: "Lua", runner: "cloud", exts: ["lua"], main: "main.lua", local: ["lua main.lua"], install: "Lua 5.4 (lua.org).", note: "Se ejecuta en un servidor de pruebas." },
  { id: "bash", name: "Bash (scripts de terminal)", runner: "cloud", exts: ["sh"], main: "script.sh", local: ["bash script.sh"], install: "Viene en Linux y Mac; en Windows usa WSL o Git Bash.", note: "Se ejecuta en un servidor de pruebas aislado." },
  { id: "swift", name: "Swift", runner: "none", exts: ["swift"], main: "main.swift", local: ["swift main.swift"], install: "Xcode (Mac) o Swift para Linux/Windows (swift.org).", note: "Mon Code lo revisa, pero el servidor de pruebas no ejecuta Swift ahora: pruébalo en tu compu." },
  { id: "haskell", name: "Haskell", runner: "cloud", exts: ["hs"], main: "Main.hs", local: ["runghc Main.hs"], install: "GHCup (haskell.org/ghcup).", note: "Se compila y ejecuta en un servidor de pruebas." },
  { id: "kotlin", name: "Kotlin", runner: "none", exts: ["kt", "kts"], main: "Main.kt", local: ["kotlinc Main.kt -include-runtime -d app.jar", "java -jar app.jar"], install: "Kotlin (kotlinlang.org) o Android Studio.", note: "Mon Code lo revisa, pero no lo ejecuta aquí: pruébalo en tu compu." },
  { id: "dart", name: "Dart / Flutter", runner: "none", exts: ["dart"], main: "lib/main.dart", local: ["dart run", "flutter run (si es app de Flutter)"], install: "Dart o Flutter (flutter.dev).", note: "Mon Code lo revisa, pero no lo ejecuta aquí: pruébalo en tu compu." },
  { id: "arduino", name: "Arduino (UNO, Nano, Mega…)", runner: "board", exts: ["ino"], main: "sketch/sketch.ino", local: ["arduino-cli compile --fqbn arduino:avr:uno sketch", "arduino-cli upload -p PUERTO --fqbn arduino:avr:uno sketch"], install: "Arduino IDE (arduino.cc) o MonLocal con Arduino Local.", note: "Simulación en la nube (pines, Serial y tiempos) y subida real a la placa con MonLocal." },
  { id: "esp32", name: "ESP32 / ESP8266 (Arduino)", runner: "board", exts: ["ino"], main: "sketch/sketch.ino", local: ["En Arduino IDE instala «esp32 by Espressif», elige tu placa y pulsa Subir"], install: "Arduino IDE con el paquete de placas de Espressif.", note: "Simulación en la nube de la lógica (pines, Serial y tiempos); el WiFi se simula." },
  { id: "raspberrypi", name: "Raspberry Pi (Python con GPIO)", runner: "board", exts: ["py"], main: "main.py", local: ["python3 main.py"], install: "Raspberry Pi OS ya trae Python 3 y gpiozero.", note: "Simulación en la nube de los pines (LED, botones, sensores) con tiempo acelerado; en la Pi funciona igual." },
  { id: "micropython", name: "MicroPython (Raspberry Pi Pico, ESP32)", runner: "board", exts: ["py"], main: "main.py", local: ["Con Thonny: abre main.py, elige «MicroPython» y pulsa Ejecutar", "o: mpremote cp main.py :main.py"], install: "Thonny (thonny.org) y el firmware de MicroPython en la placa.", note: "Simulación en la nube del módulo machine (Pin, PWM, ADC) con tiempo acelerado." }
];

export const langById = (id: string): LangInfo => LANGS.find(l => l.id === id) ?? LANGS[0];
const extOf = (p: string) => (p.includes(".") ? p.split(".").pop()!.toLowerCase() : "");

/** Palabras de la petición que apuntan a un lenguaje o placa (para un proyecto vacío o el de ejemplo). */
const ASK: [string, RegExp][] = [
  ["micropython", /\b(micro ?python|raspberry pi pico|pi pico|\bpico\b|rp2040)\b/i],
  ["raspberrypi", /\b(raspberry|raspberri|rasberry|rpi|gpiozero|rpi\.gpio)\b/i],
  ["esp32", /\b(esp32|esp8266|esp-32|nodemcu)\b/i],
  ["arduino", /\b(arduino|sketch|\.ino\b|uno r3|arduino nano|arduino mega)\b/i],
  ["rust", /\b(rust|cargo)\b/i],
  ["python", /\b(python|pyhton|phyton|pyton)\b/i],
  ["cpp", /(^|[^a-z])(c\+\+|cpp)(?![a-z])/i],
  ["csharp", /(\bc#|\bcsharp\b|\.net\b)/i],
  ["c", /\b(en|lenguaje) c\b/i],
  ["java", /\bjava\b(?!\s*script)/i],
  ["go", /\b(golang|en go\b|lenguaje go)\b/i],
  ["typescript", /\btypescript\b(?![\s\S]*\b(p[aá]gina|web|html|navegador)\b)/i],
  ["node", /\b(node(\.?js)?|express)\b/i],
  ["ruby", /\bruby\b/i], ["php", /\bphp\b/i], ["lua", /\blua\b/i], ["swift", /\bswift\b/i], ["haskell", /\bhaskell\b/i],
  ["kotlin", /\bkotlin\b/i], ["dart", /\b(dart|flutter)\b/i],
  ["bash", /\b(bash|script de terminal|shell script)\b/i]
];
export function langFromInstruction(text: string): string | null {
  for (const [id, re] of ASK) if (re.test(text)) return id;
  return null;
}

/** Lenguaje del proyecto a partir de sus archivos (lo que más pesa gana). Sin archivos de código: web. */
export function detectLang(files: Record<string, string>): string {
  const paths = Object.keys(files);
  const has = (re: RegExp) => paths.some(p => re.test(p));
  const any = (re: RegExp) => paths.some(p => re.test(files[p] ?? ""));
  if (has(/\.ino$/i)) return any(/\b(WiFi\.h|ESP8266WiFi|esp_|ESP32|BluetoothSerial)\b/) ? "esp32" : "arduino";
  if (has(/(^|\/)platformio\.ini$/i)) return any(/esp32|esp8266/i) ? "esp32" : "arduino";
  if (has(/(^|\/)Cargo\.toml$/i) || has(/\.rs$/i)) return "rust";
  if (has(/(^|\/)go\.mod$/i) || has(/\.go$/i)) return "go";
  if (has(/\.py$/i)) {
    const py = paths.filter(p => /\.py$/i.test(p)).map(p => files[p]).join("\n");
    if (/^\s*(from|import)\s+(machine|utime|network|neopixel|rp2)\b/m.test(py)) return "micropython";
    if (/^\s*(from|import)\s+(gpiozero|RPi\.GPIO|RPi|picamera2?|smbus2?|board|adafruit_)/m.test(py)) return "raspberrypi";
    if (!has(/\.html?$/i)) return "python";
  }
  const code = (ext: string[]) => paths.filter(p => ext.includes(extOf(p))).reduce((n, p) => n + (files[p]?.length ?? 0), 0);
  const scores: [string, number][] = [
    ["cpp", code(["cpp", "cc", "cxx", "hpp", "hh"])], ["c", code(["c"])], ["java", code(["java"])], ["csharp", code(["cs"])],
    ["ruby", code(["rb"])], ["php", code(["php"])], ["lua", code(["lua"])], ["bash", code(["sh"])], ["swift", code(["swift"])],
    ["haskell", code(["hs"])], ["kotlin", code(["kt", "kts"])], ["dart", code(["dart"])]
  ];
  if (!has(/\.html?$/i)) {
    if (has(/\.ts$/i) && !has(/\.tsx$/i) && !has(/\.js$/i)) scores.push(["typescript", code(["ts"]) + 1]);
    if (has(/\.(m|c)?js$/i) && (has(/(^|\/)package\.json$/i) || any(/\brequire\(|process\.(argv|stdin|exit)|from ["']node:/))) scores.push(["node", code(["js", "mjs", "cjs"]) + 1]);
  }
  const best = scores.sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : "web";
}

/** ¿El proyecto es una placa con Python (Pi o MicroPython)? Útil para saber qué simulador usar. */
export const isBoardPython = (id: string) => id === "raspberrypi" || id === "micropython";
export const isArduinoLike = (id: string) => id === "arduino" || id === "esp32";

/** Archivo principal del proyecto para ese lenguaje (el que existe; si no, el de por defecto). */
export function mainFile(id: string, files: Record<string, string>): string | null {
  const l = langById(id);
  const paths = Object.keys(files);
  if (paths.includes(l.main)) return l.main;
  const prefer: Record<string, RegExp> = {
    python: /(^|\/)(main|app|__main__)\.py$/i, raspberrypi: /(^|\/)main\.py$/i, micropython: /(^|\/)main\.py$/i,
    rust: /(^|\/)main\.rs$/i, go: /(^|\/)main\.go$/i, c: /(^|\/)main\.c$/i, cpp: /(^|\/)main\.(cpp|cc|cxx)$/i,
    java: /(^|\/)Main\.java$/, node: /(^|\/)(index|main|app)\.(m|c)?js$/i, typescript: /(^|\/)(main|index)\.ts$/i,
    csharp: /(^|\/)Program\.cs$/i, arduino: /\.ino$/i, esp32: /\.ino$/i, web: /(^|\/)index\.html?$/i
  };
  const re = prefer[id];
  const hit = re && paths.find(p => re.test(p));
  if (hit) return hit;
  if (id === "java") { const m = paths.find(p => /\.java$/.test(p) && /public\s+static\s+void\s+main\s*\(/.test(files[p])); if (m) return m; }
  if (id === "go") { const m = paths.find(p => /\.go$/.test(p) && /func\s+main\s*\(/.test(files[p])); if (m) return m; }
  if (id === "c" || id === "cpp") { const m = paths.find(p => /\.(c|cpp|cc|cxx)$/.test(p) && /\bint\s+main\s*\(/.test(files[p])); if (m) return m; }
  return paths.find(p => l.exts.includes(extOf(p)) && !/\.(h|hpp|hh)$/.test(p)) ?? null;
}

/** Instrucciones en texto para ejecutarlo en tu propia computadora (o en la placa). */
export function howToRun(id: string): string {
  const l = langById(id);
  return [`Para ejecutarlo en tu computadora necesitas: ${l.install}`, "En una terminal, dentro de la carpeta del proyecto:", ...l.local.map(c => `  ${c}`)].join("\n");
}

// ───────────── Plantillas para empezar ─────────────
const PY = `def saludar(nombre: str) -> str:
    return f"¡Hola, {nombre}! Bienvenido a Mon Code."


def main() -> None:
    print(saludar("Capi"))
    numeros = [3, 1, 4, 1, 5, 9, 2, 6]
    print("Ordenados:", sorted(numeros))
    print("Suma:", sum(numeros))


if __name__ == "__main__":
    main()
`;
const RUST_MAIN = `fn saludar(nombre: &str) -> String {
    format!("¡Hola, {}! Bienvenido a Mon Code.", nombre)
}

fn main() {
    println!("{}", saludar("Capi"));
    let mut numeros = vec![3, 1, 4, 1, 5, 9, 2, 6];
    numeros.sort();
    let suma: i32 = numeros.iter().sum();
    println!("Ordenados: {:?}", numeros);
    println!("Suma: {}", suma);
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn saluda() {
        assert!(saludar("Ana").contains("Ana"));
    }
}
`;
const ARDUINO = `// Parpadeo con mensajes por el monitor serial.
// Conexión: LED integrado (pin 13). No necesitas nada más.
const int LED = LED_BUILTIN;
unsigned long ultimo = 0;
bool encendido = false;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino listo");
}

void loop() {
  if (millis() - ultimo >= 1000) {
    ultimo = millis();
    encendido = !encendido;
    digitalWrite(LED, encendido ? HIGH : LOW);
    Serial.println(encendido ? "LED encendido" : "LED apagado");
  }
}
`;
const RPI = `# Raspberry Pi: un LED que parpadea y un botón que lo detiene.
# Conexión (numeración BCM): LED en GPIO 17 con resistencia de 330 ohm a GND; botón entre GPIO 2 y GND.
from gpiozero import LED, Button
from time import sleep

led = LED(17)
boton = Button(2)

print("Parpadeando. Pulsa el botón para terminar.")
while not boton.is_pressed:
    led.toggle()
    sleep(0.5)

led.off()
print("Listo, botón pulsado.")
`;
const MICROPY = `# MicroPython (Raspberry Pi Pico): el LED integrado parpadea.
from machine import Pin
import time

led = Pin("LED", Pin.OUT)

for i in range(10):
    led.toggle()
    print("Parpadeo", i + 1)
    time.sleep(0.5)

print("Terminado")
`;
const readme = (title: string, id: string) => `# ${title}\n\n${langById(id).note}\n\n## Ejecutarlo en tu computadora\n\n${howToRun(id).split("\n").map(l => l.startsWith("  ") ? `    ${l.trim()}` : l).join("\n")}\n`;

export interface Template { id: string; lang: string; name: string; desc: string; files: Record<string, string> }
export const TEMPLATES: Template[] = [
  { id: "python", lang: "python", name: "Python", desc: "Programa de consola", files: { "main.py": PY, "README.md": readme("Proyecto de Python", "python") } },
  { id: "rust", lang: "rust", name: "Rust", desc: "Proyecto de Cargo", files: { "Cargo.toml": `[package]\nname = "mi_proyecto"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\n`, "src/main.rs": RUST_MAIN, "README.md": readme("Proyecto de Rust", "rust") } },
  { id: "arduino", lang: "arduino", name: "Arduino", desc: "Parpadeo con Serial", files: { "sketch/sketch.ino": ARDUINO, "README.md": readme("Proyecto de Arduino", "arduino") } },
  { id: "raspberrypi", lang: "raspberrypi", name: "Raspberry Pi", desc: "LED y botón (gpiozero)", files: { "main.py": RPI, "README.md": readme("Proyecto de Raspberry Pi", "raspberrypi") } },
  { id: "micropython", lang: "micropython", name: "Pico / MicroPython", desc: "LED integrado", files: { "main.py": MICROPY, "README.md": readme("Proyecto de MicroPython", "micropython") } },
  { id: "cpp", lang: "cpp", name: "C++", desc: "Programa de consola", files: { "main.cpp": `#include <algorithm>\n#include <iostream>\n#include <numeric>\n#include <vector>\n\nint main() {\n    std::cout << "¡Hola desde Mon Code!\\n";\n    std::vector<int> numeros{3, 1, 4, 1, 5, 9, 2, 6};\n    std::sort(numeros.begin(), numeros.end());\n    std::cout << "Suma: " << std::accumulate(numeros.begin(), numeros.end(), 0) << "\\n";\n    return 0;\n}\n`, "README.md": readme("Proyecto de C++", "cpp") } },
  { id: "c", lang: "c", name: "C", desc: "Programa de consola", files: { "main.c": `#include <stdio.h>\n\nint main(void) {\n    int numeros[] = {3, 1, 4, 1, 5, 9, 2, 6};\n    int suma = 0;\n    for (int i = 0; i < 8; i++) suma += numeros[i];\n    printf("¡Hola desde Mon Code! Suma: %d\\n", suma);\n    return 0;\n}\n`, "README.md": readme("Proyecto de C", "c") } },
  { id: "java", lang: "java", name: "Java", desc: "Programa de consola", files: { "Main.java": `import java.util.Arrays;\n\npublic class Main {\n    public static void main(String[] args) {\n        int[] numeros = {3, 1, 4, 1, 5, 9, 2, 6};\n        Arrays.sort(numeros);\n        System.out.println("¡Hola desde Mon Code!");\n        System.out.println("Ordenados: " + Arrays.toString(numeros));\n    }\n}\n`, "README.md": readme("Proyecto de Java", "java") } },
  { id: "go", lang: "go", name: "Go", desc: "Programa de consola", files: { "go.mod": "module miproyecto\n\ngo 1.22\n", "main.go": `package main\n\nimport (\n\t"fmt"\n\t"sort"\n)\n\nfunc main() {\n\tnumeros := []int{3, 1, 4, 1, 5, 9, 2, 6}\n\tsort.Ints(numeros)\n\tfmt.Println("¡Hola desde Mon Code!")\n\tfmt.Println("Ordenados:", numeros)\n}\n`, "README.md": readme("Proyecto de Go", "go") } },
  { id: "node", lang: "node", name: "Node.js", desc: "Programa de consola", files: { "index.js": `const numeros = [3, 1, 4, 1, 5, 9, 2, 6];\nconsole.log("¡Hola desde Mon Code!");\nconsole.log("Ordenados:", [...numeros].sort((a, b) => a - b).join(", "));\n`, "package.json": `{\n  "name": "mi-proyecto",\n  "version": "1.0.0",\n  "type": "commonjs",\n  "scripts": { "start": "node index.js" }\n}\n`, "README.md": readme("Proyecto de Node.js", "node") } },
  { id: "csharp", lang: "csharp", name: "C#", desc: "Programa de consola", files: { "Program.cs": `using System;\nusing System.Linq;\n\nclass Program\n{\n    static void Main()\n    {\n        int[] numeros = { 3, 1, 4, 1, 5, 9, 2, 6 };\n        Console.WriteLine("¡Hola desde Mon Code!");\n        Console.WriteLine("Suma: " + numeros.Sum());\n    }\n}\n`, "README.md": readme("Proyecto de C#", "csharp") } }
];

/** Bloques ```lenguaje del Markdown para cada lenguaje (así la IA y el editor nombran igual los bloques). */
export const FENCE: Record<string, string> = {
  py: "python", rs: "rust", c: "c", h: "c", cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", hh: "cpp", java: "java", go: "go",
  js: "javascript", mjs: "javascript", cjs: "javascript", ts: "typescript", cs: "csharp", rb: "ruby", php: "php", lua: "lua", sh: "bash",
  swift: "swift", hs: "haskell", kt: "kotlin", dart: "dart", ino: "cpp", toml: "toml", ini: "ini", html: "html", css: "css", json: "json", md: "markdown"
};
