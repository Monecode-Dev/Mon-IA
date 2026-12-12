import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, isPanelSecret, mask, normalizeConfig } from "./settings.js";
describe("ajustes en vivo y claves del panel", () => {
  it("sin documento usa los valores por defecto (y las variables de entorno si existen)", () => {
    expect(normalizeConfig(undefined)).toEqual(DEFAULT_CONFIG);
    expect(normalizeConfig({}, { MON_GUEST_MESSAGES: "20" }).guests.messages).toBe(20);
  });
  it("valida y recorta lo que se guarda", () => {
    const c = normalizeConfig({ images: { enabled: false, perDayGlobal: 999999 }, guests: { messages: -3 }, announcement: { active: true, text: "  Hola  ", level: "rojo" },
      suggestions: [{ label: "A", prompt: "x" }, { label: "", prompt: "y" }, 5, ...Array(10).fill({ label: "B", prompt: "z" })] });
    expect([c.images.enabled, c.images.perDayGlobal, c.guests.messages]).toEqual([false, 5000, 0]);
    expect(c.images.defaultModel).toBe("Mon-2.4-Picture");
    expect(normalizeConfig({ images: { defaultModel: "Mon-2.4-Picture-Edit", promptGuidance: "  detalle  " }, code: { instructions: "  revisa tests  " } })).toMatchObject({ images: { defaultModel: "Mon-2.4-Picture-Edit", promptGuidance: "detalle" }, code: { instructions: "revisa tests" } });
    expect(c.announcement).toEqual({ active: true, text: "Hola", level: "info" });
    expect(c.suggestions.length).toBe(6); expect(c.suggestions[0]).toEqual({ label: "A", prompt: "x" });
  });
  it("normaliza interacciones especiales y limita medios y botones", () => {
    const c = normalizeConfig({ interactions: [{ id: "demo", enabled: true, trigger: "  esfera  ", match: "question", title: "Prueba", note: "Hola", appearance: "sticky", imagePosition: "side", imageUrl: "https://example.com/a.png", audioFadeInMs: 1250, audioFadeOutMs: 2300, videoFadeInMs: 500, videoFadeOutMs: 700, buttons: [{ label: "Ver", prompt: "Explícame" }, { label: "", prompt: "x" }] }] });
    expect(c.interactions).toHaveLength(1);
    expect(c.interactions[0]).toMatchObject({ id: "demo", trigger: "esfera", match: "question", appearance: "sticky", imagePosition: "side", imageUrl: "https://example.com/a.png", audioFadeInMs: 1250, audioFadeOutMs: 2300, videoFadeInMs: 500, videoFadeOutMs: 700, buttons: [{ label: "Ver", prompt: "Explícame" }] });
  });
  it("valida la biblioteca de imágenes y solo conserva URL HTTPS", () => {
    const c = normalizeConfig({ imageLibrary: [{ id: "a", name: "Foto", url: "https://cdn.example/a.png" }, { id: "b", name: "Insegura", url: "javascript:alert(1)" }] });
    expect(c.imageLibrary).toEqual([{ id: "a", name: "Foto", url: "https://cdn.example/a.png" }]);
  });
  it("solo se pueden guardar claves conocidas y nunca se muestran completas", () => {
    expect(isPanelSecret("GEMINI_API_KEY")).toBe(true); expect(isPanelSecret("MISTRAL_API_KEY")).toBe(true);
    expect(isPanelSecret("FIREBASE_SERVICE_ACCOUNT")).toBe(false); expect(isPanelSecret("MON_ADMIN_BOOTSTRAP_UID")).toBe(false);
    expect(mask("AIzaSyABCDEF1234")).toBe("••••••••1234"); expect(mask("")).toBe("");
  });
});
