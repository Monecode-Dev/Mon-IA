import { describe, expect, it } from "vitest";
import { ALL_ALIASES, MONLOCAL_PRESETS, PHONE_FILES, buildMonLocal, storageFor, tagListed } from "./monLocalCatalog.js";

describe("tagListed", () => {
  const html = `<a href="/library/qwen2.5:7b">qwen2.5:7b</a> qwen2.5:14b-instruct-q4_K_M <span>qwen2.5:0.5b</span>`;
  it("encuentra la etiqueta exacta", () => { expect(tagListed(html, "qwen2.5", "7b")).toBe(true); expect(tagListed(html, "qwen2.5", "0.5b")).toBe(true); });
  it("no confunde una etiqueta más larga", () => { expect(tagListed(html, "qwen2.5", "14b")).toBe(false); expect(tagListed(html, "qwen2.5", "1.5b")).toBe(false); });
  it("no confunde otra familia", () => { expect(tagListed("qwen2.5-coder:7b", "qwen2.5", "7b")).toBe(false); });
});

describe("buildMonLocal", () => {
  it("llena todos los alias de texto y deja apagado el de imagen", () => {
    const { models, ok } = buildMonLocal({}, { "qwen2.5": null, "qwen2.5-coder": null, qwen3: null });
    expect(ok).toBe(MONLOCAL_PRESETS.length);
    expect(Object.keys(models).sort()).toEqual([...ALL_ALIASES].sort());
    for (const p of MONLOCAL_PRESETS) {
      const m = models[p.alias];
      expect(m.enabled && m.availabilityVerified).toBe(true);
      expect(m.verificationSource.startsWith("https://ollama.com/library/")).toBe(true);
      expect(m.modalities).toBe("texto");
      expect(m.minRamGb).toBeGreaterThan(0); expect(m.minStorageGb).toBeGreaterThan(0);
      expect(m.ollamaModel).toMatch(/^[a-zA-Z0-9._:/-]{1,160}$/);
    }
    expect(models["Mon-2.4-Picture"].enabled).toBe(false);
  });
  it("si una etiqueta ya no existe, deja ese alias como estaba", () => {
    const prev = { "Mon-7.7": { ollamaModel: "viejo:1b", enabled: true } };
    const { models, ok, lines } = buildMonLocal(prev, { "qwen2.5": ["0.5b", "1.5b", "7b", "14b"], "qwen2.5-coder": null, qwen3: null });
    expect(models["Mon-7.7"].ollamaModel).toBe("viejo:1b");
    expect(ok).toBe(MONLOCAL_PRESETS.length - 1);
    expect(lines.some(l => l.includes("Mon-7.7") && l.includes("ya no aparece"))).toBe(true);
  });
  it("el disco tiene margen", () => { expect(storageFor(4.7)).toBe(7); expect(storageFor(0.4)).toBe(1); expect(storageFor(20)).toBe(26); });
});

describe("PHONE_FILES", () => {
  it("son descargas https de Hugging Face", () => { for (const f of PHONE_FILES) expect(f.url.startsWith("https://huggingface.co/")).toBe(true); });
});
