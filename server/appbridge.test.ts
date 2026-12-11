import { describe, expect, it } from "vitest";
import vm from "node:vm";
import { MONIA_BRIDGE, appAiModels, injectMonIA, usesMonIA, wantsAppAi } from "../src/lib/appAi.js";

describe("Mon Code pregunta el modelo cuando el pedido lleva IA", () => {
  it("detecta pedidos con IA", () => {
    for (const t of ["Haz un juego con un NPC que hable con IA", "un chatbot de recetas", "quiero que la inteligencia artificial cree los acertijos", "Un juego donde el personaje te responda lo que le preguntes", "usa Mon IA para las pistas", "añade una IA rival"])
      expect(wantsAppAi(t), t).toBe(true);
  });
  it("no pregunta en pedidos normales", () => {
    for (const t of ["Un juego de plataformas con 3 niveles, monedas, enemigos y menú", "Añade sonidos y controles táctiles", "haz que se vea moderno", "cambia la paleta de colores", "agrega una tabla de puntajes", "corrige el error de la consola"])
      expect(wantsAppAi(t), t).toBe(false);
  });
  it("ofrece los modelos del plan menos el de fotos", () => {
    expect(appAiModels(["Mon-5.5", "Mon-2.4-Picture", "Mon-6.8-Code"])).toEqual(["Mon-5.5", "Mon-6.8-Code"]);
  });
  it("sabe si el código usa window.MonIA", () => {
    expect(usesMonIA("const r = await MonIA.ask('hola')")).toBe(true);
    expect(usesMonIA("window.MonIA . chat({})")).toBe(true);
    expect(usesMonIA("const ia = 'MonIA'")).toBe(false);
  });
  it("inyecta window.MonIA al inicio del head", () => {
    const out = injectMonIA("<!doctype html><html><head><title>x</title></head><body></body></html>");
    expect(out.indexOf("window.MonIA")).toBeLessThan(out.indexOf("<title>"));
    expect(injectMonIA("<h1>trozo</h1>").startsWith("<script>")).toBe(true);
    expect(MONIA_BRIDGE).not.toMatch(/api[_-]?key|Bearer|Authorization|getIdToken/i);
  });
});

/** Ejecuta el script inyectado en un «marco» falso para comprobar el ida y vuelta de mensajes. */
function fakeFrame() {
  const listeners: ((e: { data: unknown; source: unknown }) => void)[] = [];
  const sent: Record<string, unknown>[] = [];
  const parent = { postMessage: (m: Record<string, unknown>) => sent.push(m) };
  const ctx = vm.createContext({ parent, addEventListener: (_: string, f: (e: { data: unknown; source: unknown }) => void) => listeners.push(f), setTimeout, clearTimeout, Promise, Error, Array, String, Number, Date });
  (ctx as Record<string, unknown>).window = ctx;
  vm.runInContext(MONIA_BRIDGE.replace(/^<script>|<\/script>$/g, ""), ctx);
  const fromHost = (data: unknown, source: unknown = parent) => listeners.forEach(f => f({ data, source }));
  return { MonIA: (ctx as { MonIA: { ask: (t: string, o?: object) => Promise<string>; chat: (o: object) => Promise<string> } }).MonIA, sent, fromHost };
}

describe("window.MonIA dentro de la app", () => {
  it("pide a la página de Mon IA y recibe el texto por partes", async () => {
    const f = fakeFrame(); const parts: string[] = [];
    const p = f.MonIA.ask("¿Quién eres?", { system: "Eres un zorro", onText: (t: string) => parts.push(t) });
    expect(f.sent).toHaveLength(1);
    const req = f.sent[0] as { __monIA: number; id: string; system: string; messages: unknown[] };
    expect(req.__monIA).toBe(1); expect(req.system).toBe("Eres un zorro"); expect(req.messages).toEqual([{ role: "user", content: "¿Quién eres?" }]);
    f.fromHost({ __monIA: 2, id: req.id, delta: "Soy " });
    f.fromHost({ __monIA: 2, id: req.id, delta: "Zorry" }, {}); // de otra ventana: se ignora
    f.fromHost({ __monIA: 2, id: req.id, delta: "Zorry" });
    f.fromHost({ __monIA: 2, id: req.id, done: true, text: "Soy Zorry" });
    await expect(p).resolves.toBe("Soy Zorry"); expect(parts).toEqual(["Soy ", "Soy Zorry"]);
  });
  it("los errores llegan como Error en español", async () => {
    const f = fakeFrame();
    const p = f.MonIA.chat({ messages: [{ role: "user", content: "hola" }] });
    const id = (f.sent[0] as { id: string }).id;
    f.fromHost({ __monIA: 2, id, error: "Se acabaron los mensajes del creador de esta app por ahora." });
    await expect(p).rejects.toThrow("Se acabaron los mensajes");
  });
});
