// TEMPORAL: genera bocetos del agente para compilarlos con arduino-cli real. Se borra antes de publicar.
import { mkdirSync, writeFileSync } from "node:fs";
import { buildAgent, type AgentBoardId, type PartId } from "../../src/lib/arduinoAgent.ts";
const all: PartId[] = ["boton", "led", "rele", "servo", "buzzer", "dht11", "ldr", "ultrasonico", "oled"];
const lcd: PartId[] = [...all.filter(x => x !== "oled"), "lcd"];
const jobs: string[] = [];
const fq: Record<AgentBoardId, string[]> = { esp32: ["esp32:esp32:esp32"], esp8266: ["esp8266:esp8266:nodemcuv2"], unor4wifi: ["arduino:renesas_uno:unor4wifi"], usb: ["arduino:avr:uno", "arduino:avr:nano", "arduino:avr:mega"] };
for (const board of Object.keys(fq) as AgentBoardId[]) {
  for (const [tag, parts] of [["todo", all], ["lcd", lcd], ["nada", []], ["led", ["led"]]] as [string, PartId[]][]) {
    const name = `Agente_${board}_${tag}`;
    const plan = buildAgent({ board, parts, name: "Prueba", goal: "Cuida mi planta \"ya\" ?? \\ fin", checkEveryMin: 5, key: "mond_" + "a".repeat(32) });
    mkdirSync(`sketches/${name}`, { recursive: true });
    writeFileSync(`sketches/${name}/${name}.ino`, plan.code);
    for (const f of fq[board]) jobs.push(`${f} sketches/${name}`);
  }
}
writeFileSync("sketches/jobs.txt", jobs.join("\n") + "\n");
console.log(jobs.length, "compilaciones");
