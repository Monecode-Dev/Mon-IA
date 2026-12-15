import { describe, it, expect } from "vitest";
import { parseGeminiModels, normalizeMedia } from "./media.js";
describe("modelos de Gemini", () => {
  it("lee las páginas y marca los de video", () => {
    const m = parseGeminiModels([{ models: [{ name: "models/gemini-3.5-flash", displayName: "Gemini 3.5 Flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/veo-3.0-generate-001", displayName: "Veo 3", supportedGenerationMethods: ["predictLongRunning"] }] }, { models: [{ name: "models/../x" }, { name: "models/veo-3.0-generate-001" }] }]);
    expect(m.map(x => x.id)).toEqual(["veo-3.0-generate-001", "gemini-3.5-flash"]);
    expect(m[0].video).toBe(true); expect(m[1].video).toBe(false);
  });
  it("el video real viene apagado", () => { expect(normalizeMedia({}).video.real).toBe(false); expect(normalizeMedia({ video: { real: true } }).video.real).toBe(true); });
});
