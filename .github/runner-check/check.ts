// Prueba TEMPORAL: ejecuta ejemplos reales en el servidor de compilación (no va a main).
import { runProject } from "../../server/codeRun.ts";
import { TEMPLATES } from "../../src/lib/codeLangs.ts";
type Case = { name: string; lang: string; files: Record<string, string>; main: string; stdin?: string; expect: RegExp; fail?: boolean };
const cases: Case[] = [];
const mains: Record<string, string> = { python: "main.py", rust: "src/main.rs", arduino: "sketch/sketch.ino", raspberrypi: "main.py", micropython: "main.py", cpp: "main.cpp", c: "main.c", java: "Main.java", go: "main.go", node: "index.js", csharp: "Program.cs" };
for (const t of TEMPLATES) cases.push({ name: `plantilla ${t.id}`, lang: t.lang, files: t.files, main: mains[t.id], expect: /Mon Code|LED|Arduino|Parpadeo|Simulaci/ });
cases.push(
  { name: "python varios archivos + entrada", lang: "python", main: "main.py", stdin: "7\n", files: { "main.py": "from util import doble\nn = int(input())\nprint('doble', doble(n))\n", "util.py": "def doble(x):\n    return 2 * x\n" }, expect: /doble 14/ },
  { name: "python error", lang: "python", main: "main.py", files: { "main.py": "print(1/0)\n" }, expect: /ZeroDivision/, fail: true },
  { name: "rust módulos", lang: "rust", main: "src/main.rs", files: { "Cargo.toml": "", "src/main.rs": "mod util;\nfn main() { println!(\"suma {}\", util::suma(2, 3)); }\n", "src/util.rs": "pub fn suma(a: i32, b: i32) -> i32 { a + b }\n" }, expect: /suma 5/ },
  { name: "rust error compilación", lang: "rust", main: "src/main.rs", files: { "src/main.rs": "fn main() { let x: i32 = \"a\"; }\n" }, expect: /main\.rs|mismatched/, fail: true },
  { name: "c dos archivos + math", lang: "c", main: "main.c", files: { "main.c": "#include <stdio.h>\n#include <math.h>\n#include \"util.h\"\nint main(void){ double r = 2.0; printf(\"%.2f %d\\n\", sqrt(r*8), cuadrado(3)); return 0; }\n", "util.h": "int cuadrado(int x);\n", "util.c": "#include \"util.h\"\nint cuadrado(int x){ return x*x; }\n" }, expect: /4\.00 9/ },
  { name: "cpp dos archivos", lang: "cpp", main: "main.cpp", files: { "main.cpp": "#include <iostream>\n#include \"saludo.hpp\"\nint main(){ std::cout << saludo(\"Capi\") << std::endl; }\n", "saludo.hpp": "#pragma once\n#include <string>\nstd::string saludo(const std::string&);\n", "saludo.cpp": "#include \"saludo.hpp\"\nstd::string saludo(const std::string& n){ return \"Hola \" + n; }\n" }, expect: /Hola Capi/ },
  { name: "java dos clases", lang: "java", main: "Main.java", files: { "Main.java": "public class Main { public static void main(String[] a) { System.out.println(\"¡Área: \" + new Rect(2, 3).area()); } }\n", "Rect.java": "public class Rect { int w, h; Rect(int w, int h) { this.w = w; this.h = h; } int area() { return w * h; } }\n" }, expect: /Área: 6/ },
  { name: "go dos archivos", lang: "go", main: "main.go", files: { "go.mod": "module x\n\ngo 1.22\n", "main.go": "package main\n\nimport \"fmt\"\n\nfunc main() { fmt.Println(\"doble\", doble(4)) }\n", "util.go": "package main\n\nfunc doble(x int) int { return x * 2 }\n" }, expect: /doble 8/ },
  { name: "node require", lang: "node", main: "index.js", files: { "index.js": "const { suma } = require('./util');\nconsole.log('suma', suma(2, 2));\n", "util.js": "exports.suma = (a, b) => a + b;\n" }, expect: /suma 4/ },
  { name: "typescript", lang: "typescript", main: "main.ts", files: { "main.ts": "const n: number = 21;\nconsole.log(`doble ${n * 2}`);\n" }, expect: /doble 42/ },
  { name: "csharp", lang: "csharp", main: "Program.cs", files: { "Program.cs": "using System;\nclass P { static void Main() { Console.WriteLine(\"hola C#\"); } }\n" }, expect: /hola C#/ },
  { name: "ruby", lang: "ruby", main: "main.rb", files: { "main.rb": "puts 'hola ruby'\n" }, expect: /hola ruby/ },
  { name: "php", lang: "php", main: "index.php", files: { "index.php": "<?php echo 'hola php', PHP_EOL;\n" }, expect: /hola php/ },
  { name: "lua", lang: "lua", main: "main.lua", files: { "main.lua": "print('hola lua')\n" }, expect: /hola lua/ },
  { name: "bash", lang: "bash", main: "script.sh", files: { "script.sh": "#!/usr/bin/env bash\necho hola bash\n" }, expect: /hola bash/ },
  { name: "swift", lang: "swift", main: "main.swift", files: { "main.swift": "print(\"hola swift\")\n" }, expect: /hola swift/ },
  { name: "haskell", lang: "haskell", main: "Main.hs", files: { "Main.hs": "main :: IO ()\nmain = putStrLn \"hola haskell\"\n" }, expect: /hola haskell/ },
  { name: "arduino servo + interrupción", lang: "arduino", main: "s/s.ino", stdin: "5\n", files: { "s/s.ino": "#include <Servo.h>\nServo s; volatile int n = 0;\nvoid setup(){ Serial.begin(9600); pinMode(2, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(2), contar, FALLING); s.attach(9); Serial.println(Serial.parseInt() * 3); }\nvoid loop(){ s.write(90); delay(1000); s.write(0); delay(1000); Serial.println(n); }\nvoid contar(){ n++; }\n" }, expect: /15[\s\S]*servo/ },
  { name: "arduino error", lang: "arduino", main: "s/s.ino", files: { "s/s.ino": "void setup(){ Serial.begin(9600) }\nvoid loop(){}\n" }, expect: /s\.ino:1/, fail: true }
);
let bad = 0;
const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
for (const c of cases.filter(c => !only.length || only.some(o => c.name.includes(o)))) {
  await new Promise(ok => setTimeout(ok, 7000));
  try {
    const r = await runProject(c.lang, Object.entries(c.files).map(([path, content]) => ({ path, content })), c.main, c.stdin ?? "");
    const all = `${r.compileOutput}\n${r.stdout}\n${r.stderr}`;
    const pass = c.expect.test(all) && (c.fail ? !r.ok : r.ok);
    if (!pass) bad++;
    console.log(`${pass ? "OK " : "MAL"} ${c.name} [${r.compiler}] ok=${r.ok} stage=${r.stage} exit=${r.exitCode} signal=${r.signal}`);
    if (!pass || process.env.VERBOSE) console.log("   " + all.trim().slice(0, 1500).replace(/\n/g, "\n   "));
  } catch (e) { bad++; console.log(`ERR ${c.name}: ${(e as Error).message}`); }
}
console.log(`errores: ${bad}`);
