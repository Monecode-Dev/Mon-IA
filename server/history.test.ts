import { describe, expect, it } from "vitest";
import { HISTORY_CHARS, OLD_CHARS, RECENT_FULL, compactText, fitHistory, slimMessages } from "./history.js";

const msg = (i: number, n: number) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `m${i} ${"x".repeat(n)}` });
const total = (l: { content: string }[]) => l.reduce((a, m) => a + m.content.length, 0);

describe("historial de la conversación", () => {
  it("una charla corta va completa, sin tocar", () => {
    const l = [msg(0, 100), msg(1, 300), msg(2, 80)];
    expect(fitHistory(l)).toEqual(l);
  });
  it("una charla larga no pasa del tope y los mensajes nuevos van completos", () => {
    const l = Array.from({ length: 30 }, (_, i) => msg(i, 1500));
    const out = fitHistory(l);
    expect(total(out)).toBeLessThanOrEqual(HISTORY_CHARS);
    expect(out[out.length - 1]).toEqual(l[29]);
    expect(out.slice(-RECENT_FULL).every(m => !("compacted" in m))).toBe(true);
    expect(out.some(m => (m as { compacted?: boolean }).compacted)).toBe(true);
    // Hay más contexto que antes (más mensajes) aunque con menos letras que las 24 000 de antes.
    expect(out.length).toBeGreaterThan(RECENT_FULL);
  });
  it("los mensajes viejos se resumen sin su código", () => {
    const code = "Aquí está:\n```js\n" + "let a = 1;\n".repeat(200) + "```\nListo.";
    const c = compactText(code);
    expect(c).toContain("[código de 200 líneas]");
    expect(c).toContain("Listo.");
    expect(c.length).toBeLessThanOrEqual(OLD_CHARS + 1);
  });
  it("siempre va el último mensaje, aunque sea enorme", () => {
    const out = fitHistory([msg(0, 100), msg(1, 50_000)]);
    expect(out[out.length - 1].content.length).toBeGreaterThan(50_000);
  });
});

describe("versión corta para un modelo que dijo «muy largo»", () => {
  const sys = { role: "system" as const, content: "reglas" };
  it("deja las instrucciones, los últimos mensajes y el último completo", () => {
    const talk = Array.from({ length: 12 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `${i} ${"y".repeat(3000)}` }));
    const slim = slimMessages([sys, ...talk])!;
    expect(slim[0]).toEqual(sys);
    expect(slim.length).toBe(5);
    expect(slim[4]).toEqual(talk[11]);
    expect((slim[1].content as string).length).toBeLessThan(1600);
  });
  it("si no se gana espacio, no hay versión corta (no se repite lo mismo)", () => {
    expect(slimMessages([sys, { role: "user", content: "hola" }])).toBeNull();
  });
});
