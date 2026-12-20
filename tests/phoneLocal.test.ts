// Modo Local Teléfono: piezas puras (el motor real se probó en Chromium con modelos reales).
import { describe, expect, it } from "vitest";
import { canonFor, fitHistory, PHONE_MODELS } from "../src/lib/phoneLocal";
import { LOCAL_CANON_CONTEXT } from "../src/lib/localCanon";

describe("canonFor", () => {
  it("elige los puntos del canon que tienen que ver con la pregunta, sin inventar nada", () => {
    const c = canonFor(LOCAL_CANON_CONTEXT, "¿Qué es el Kunan y sus colores?");
    expect(c).toContain("Kunan es la energía del alma");
    expect(c.length).toBeLessThanOrEqual(1800 + 400);
    for (const line of c.split("\n")) expect(LOCAL_CANON_CONTEXT).toContain(line);
  });
  it("sin palabras en común deja solo la cabecera y la regla de no inventar", () => {
    const c = canonFor(LOCAL_CANON_CONTEXT, "hola");
    expect(c.split("\n")).toHaveLength(2);
    expect(c).toContain("No inventes");
  });
});

describe("fitHistory", () => {
  it("conserva los mensajes más recientes que caben", () => {
    const h = Array.from({ length: 40 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `mensaje ${i} ${"x".repeat(300)}` }));
    const out = fitHistory("sistema", h, 2048, 512);
    expect(out[0]).toEqual({ role: "system", content: "sistema" });
    expect(out.at(-1)!.content).toContain("mensaje 39");
    expect(out.length).toBeLessThan(h.length + 1);
    expect(out.slice(1).map(m => m.content).join("").length).toBeLessThanOrEqual((2048 - 512 - 64) * 3.5);
  });
  it("un mensaje enorme se recorta en vez de perderse", () => {
    const out = fitHistory("s", [{ role: "user", content: "y".repeat(50_000) }], 2048, 512);
    expect(out).toHaveLength(2); expect(out[1].content.length).toBeLessThan(50_000);
  });
  it("solo modelos con licencia que permite ofrecerlos", () => {
    expect(PHONE_MODELS.every(m => m.license === "Apache-2.0" && m.url.startsWith("https://huggingface.co/"))).toBe(true);
  });
});

import { PHONE_FILES } from "../server/monLocalCatalog";
describe("Configurar todo (panel MonLocal)", () => {
  it("revisa las mismas descargas que usa Local Teléfono", () => {
    expect(PHONE_FILES.map(f => f.url)).toEqual(PHONE_MODELS.map(m => m.url));
  });
});
