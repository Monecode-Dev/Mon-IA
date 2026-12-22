import { describe, expect, it } from "vitest";
import { AGENT_BOARDS, AGENT_PRESETS, KEY_PLACEHOLDER, actionsSpecFor, bridgeErrorLine, bridgeReplyLines, buildAgent, cString, parseBridgeLine, usableParts, agentBoard } from "../src/lib/arduinoAgent";
import { batteryLife, ledResistor, nextE12, resistorBands, voltageDivider } from "../src/lib/arduinoTools";
import { parseActionSpec } from "../server/deviceai";

const KEY = "mond_" + "A1b2".repeat(8);

describe("Mon IA Agente: guía y código", () => {
  it("cada placa genera materiales, conexiones, pasos y código", () => {
    for (const b of AGENT_BOARDS) {
      const plan = buildAgent({ board: b.id, parts: ["boton", "led", "dht11"], name: "Robot", goal: "Avísame si hace calor", checkEveryMin: 5, key: KEY });
      expect(plan.materials.length).toBeGreaterThan(4);
      expect(plan.wiring.map(w => w.part)).toEqual(["Botón", "LED", "DHT11"]);
      expect(plan.steps.length).toBeGreaterThan(6);
      expect(plan.code).toContain("void setup()");
      expect(plan.code).toContain("void loop()");
      expect(plan.code).toContain("const unsigned long CHECK_EVERY_MS = 300000UL;");
      expect(plan.code).toContain(`const uint8_t PIN_MON_LED = ${b.pins.led};`);
    }
  });
  it("las placas con WiFi llevan la clave y llaman a Mon IA; la de USB usa el Puente USB", () => {
    const esp = buildAgent({ board: "esp32", parts: ["led"], name: "", goal: "", checkEveryMin: 0, key: KEY });
    expect(esp.code).toContain(`MON_KEY = "${KEY}"`);
    expect(esp.code).toContain("/api/deviceAI");
    expect(esp.code).toContain("X-Mon-Key");
    const sinClave = buildAgent({ board: "esp32", parts: [], name: "", goal: "", checkEveryMin: 0, key: "basura" });
    expect(sinClave.code).toContain(KEY_PLACEHOLDER);
    expect(sinClave.steps.join(" ")).toContain(KEY_PLACEHOLDER);
    const usb = buildAgent({ board: "usb", parts: ["led"], name: "", goal: "hola", checkEveryMin: 0, key: KEY });
    expect(usb.code).not.toContain("MON_KEY");
    expect(usb.code).toContain("MON?");
    expect(usb.code).toContain("PROGMEM");
    expect(buildAgent({ board: "unor4wifi", parts: [], name: "", goal: "", checkEveryMin: 0 }).code).toContain("WiFiSSLClient");
  });
  it("las acciones del código son las mismas que acepta el servidor", () => {
    const spec = actionsSpecFor(["led", "rele", "servo", "buzzer"]);
    expect(parseActionSpec(spec).map(a => [a.name, a.min, a.max])).toEqual([["luz", 0, 1], ["rele", 0, 1], ["servo", 0, 180], ["pitido", 50, 2000]]);
    expect(actionsSpecFor(["dht11"])).toBe("");
  });
  it("respeta lo que cada placa puede y deja una sola pantalla", () => {
    const r = usableParts(agentBoard("esp8266"), ["ultrasonico", "oled", "lcd", "led", "led"]);
    expect(r.parts).toEqual(["led", "oled"]);
    expect(r.unsupported).toEqual(["ultrasonico"]);
    const plan = buildAgent({ board: "esp8266", parts: ["ultrasonico"], name: "", goal: "", checkEveryMin: 0 });
    expect(plan.warnings.join(" ")).toContain("NodeMCU");
  });
  it("avisa lo importante: voltaje del ESP32, ADC con WiFi y relés", () => {
    const plan = buildAgent({ board: "esp32", parts: ["ultrasonico", "ldr", "rele"], name: "", goal: "", checkEveryMin: 0 });
    const all = JSON.stringify(plan.wiring);
    expect(all).toContain("2 kΩ");
    expect(all).toContain("pin 34");
    expect(all).toContain("110/220 V");
    expect(plan.warnings.join(" ")).toContain("RELE_ACTIVO_EN_BAJO");
  });
  it("los proyectos listos arman una guía completa en cada placa", () => {
    for (const p of AGENT_PRESETS) for (const b of AGENT_BOARDS) {
      const plan = buildAgent({ board: b.id, parts: p.parts, name: p.label, goal: p.goal, checkEveryMin: p.checkEveryMin });
      expect(plan.parts.length).toBeGreaterThan(0);
      expect(plan.code).toContain("void loop()");
    }
  });
  it("el objetivo no puede romper el código", () => {
    expect(cString("hola \"mundo\" \\ ??\nfin", 100)).toBe("hola \\\"mundo\\\" \\\\ ?\\? fin");
    const plan = buildAgent({ board: "esp32", parts: [], name: "*/ hack\n#include <x>", goal: "\";\nsystem(\"rm\");//", checkEveryMin: 0 });
    expect(plan.code).not.toContain("\n#include <x>");
    expect(plan.code).toContain("const char GOAL[] = \"\\\";");
  });
});

describe("Mon IA Agente: Puente USB", () => {
  it("lee el pedido de la placa y arma la respuesta", () => {
    const req = parseBridgeLine('MON?{"text":"hola","sensors":"luz=5","goal":"g","actions":"luz:0-1","max":160,"ascii":1}');
    expect(req).toEqual({ text: "hola", sensors: "luz=5", goal: "g", actions: "luz:0-1", max: 160, ascii: true });
    expect(parseBridgeLine("Mon IA: hola")).toBe(null);
    expect(parseBridgeLine("MON?{roto")).toBe(null);
    expect(bridgeReplyLines({ text: "Listo\nya", actions: [{ name: "luz", value: 1 }] })).toEqual(["MON!Listo", "MON!ya", "MON@luz 1", "MON."]);
    expect(bridgeErrorLine("sin\nclave")).toBe("MONERR sin clave");
  });
});

describe("Taller de Arduino", () => {
  it("resistencia para un LED", () => {
    const r = ledResistor(5, 2, 15);
    expect(r.ok).toBe(true);
    expect(Math.round(r.exact)).toBe(200);
    expect(r.standard).toBe(220);
    expect(ledResistor(3.3, 3.4, 10).ok).toBe(false);
    expect(ledResistor(5, 2, 30).message).toContain("20 mA");
  });
  it("valores comerciales", () => {
    expect(nextE12(200)).toBe(220);
    expect(nextE12(1000)).toBe(1000);
    expect(nextE12(8300)).toBe(10000);
  });
  it("divisor de voltaje y batería", () => {
    expect(voltageDivider(5, 1000, 2000).vout).toBeCloseTo(3.33, 2);
    expect(voltageDivider(5, 1000, 2000).message).toContain("seguro");
    expect(voltageDivider(12, 1000, 1000).message).toContain("demasiado");
    expect(batteryLife(2000, 100).hours).toBeCloseTo(14, 1);
  });
  it("código de colores", () => {
    expect(resistorBands(220)).toEqual(["rojo", "rojo", "café", "dorado"]);
    expect(resistorBands(10000)).toEqual(["café", "negro", "naranja", "dorado"]);
    expect(resistorBands(4.7)).toEqual(["amarillo", "violeta", "dorado", "dorado"]);
    expect(resistorBands(0)).toEqual([]);
  });
});
