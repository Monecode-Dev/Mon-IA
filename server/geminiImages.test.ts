// Mon Pics: respaldo con Gemini cuando Cloudflare está saturado.
import { PNG } from "pngjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiImageModels, pickGeminiImageModels, resetGeminiImageCache, runGeminiImage, toJpegDataUrl } from "./geminiImages.js";
import { ChainError, IMAGE_MODEL, runImageChain } from "./images.js";

afterEach(() => { vi.unstubAllGlobals(); resetGeminiImageCache(); });
const CF = { accountId: "acc", token: "tok", base: "https://cf.test/client/v4" };
function png(w: number, h: number): Buffer {
  const p = new PNG({ width: w, height: h });
  for (let i = 0; i < p.data.length; i += 4) { p.data[i] = (i / 4) % 255; p.data[i + 1] = 120; p.data[i + 2] = 200; p.data[i + 3] = 255; }
  return PNG.sync.write(p);
}
const geminiOk = (buf: Buffer) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Aquí está" }, { inlineData: { mimeType: "image/png", data: buf.toString("base64") } }] } }] }), { status: 200, headers: { "content-type": "application/json" } });

describe("modelos de imagen de Gemini", () => {
  it("elige solo los que crean imágenes, del mejor al más ligero", () => {
    const list = [
      { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash-image", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3-pro-image-preview", supportedGenerationMethods: ["generateContent"] },
      { name: "models/imagen-4.0-generate-001", supportedGenerationMethods: ["predict"] },
      { name: "models/gemini-2.5-flash-preview-tts", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.0-flash-preview-image-generation", supportedGenerationMethods: ["generateContent"] }
    ];
    expect(pickGeminiImageModels(list)).toEqual(["gemini-3-pro-image-preview", "gemini-2.5-flash-image", "gemini-2.0-flash-preview-image-generation"]);
  });
  it("si la lista falla, usa el modelo estable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 500 })));
    expect(await geminiImageModels("k")).toEqual(["gemini-2.5-flash-image"]);
  });
});

describe("imagen de Gemini", () => {
  it("la devuelve como JPEG y reduce las enormes", () => {
    const url = toJpegDataUrl(png(2048, 2048), "image/png", 950_000);
    expect(url.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(url.length).toBeLessThan(950_000);
  });
  it("manda la foto a editar y la clave solo en la cabecera", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { seen.push({ url, init }); return geminiOk(png(64, 64)); }));
    const out = await runGeminiImage("gemini-2.5-flash-image", { prompt: "ponle sombrero", image: new Uint8Array([0xff, 0xd8, 1, 2]) }, "clave-secreta");
    expect(out.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(seen[0].url).not.toContain("clave-secreta");
    expect((seen[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe("clave-secreta");
    const body = JSON.parse(String(seen[0].init.body));
    expect(body.contents[0].parts[0].inline_data.mime_type).toBe("image/jpeg");
    expect(body.contents[0].parts.at(-1).text).toContain("ponle sombrero");
  });
  it("si el filtro la bloquea cuenta como rechazo (400)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 })));
    await expect(runGeminiImage("gemini-2.5-flash-image", { prompt: "x" }, "k")).rejects.toMatchObject({ status: 400 });
  });
});

describe("cadena con respaldo de Gemini", () => {
  it("Cloudflare saturado → responde Gemini", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("cf.test")) return new Response(JSON.stringify({ errors: [{ code: 4006, message: "neurons" }] }), { status: 429 });
      return geminiOk(png(64, 64));
    }));
    const r = await runImageChain([IMAGE_MODEL], "create", { prompt: "un pingüino" }, CF, { gemini: { key: "k", models: ["gemini-2.5-flash-image"] }, maxChars: 950_000 });
    expect(r.model).toBe("gemini/gemini-2.5-flash-image");
    expect(r.attempts.map(a => a.ok)).toEqual([false, true]);
    expect(calls[0]).toContain("cf.test");
  });
  it("si Cloudflare responde, no se usa Gemini", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { calls.push(url); return new Response(png(32, 32), { status: 200, headers: { "content-type": "image/png" } }); }));
    const r = await runImageChain([IMAGE_MODEL], "create", { prompt: "x" }, CF, { gemini: { key: "k", models: ["gemini-2.5-flash-image"] } });
    expect(r.model).toBe(IMAGE_MODEL);
    expect(calls.every(c => c.includes("cf.test"))).toBe(true);
  });
  it("con la clave de Cloudflare rechazada salta directo a Gemini; sin Cloudflare configurado también", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("cf.test") ? new Response("{}", { status: 401 }) : geminiOk(png(16, 16))));
    expect((await runImageChain([IMAGE_MODEL, "@cf/x/y"], "create", { prompt: "x" }, CF, { gemini: { key: "k", models: ["gemini-2.5-flash-image"] } })).attempts.length).toBe(2);
    expect((await runImageChain([IMAGE_MODEL], "create", { prompt: "x" }, null, { gemini: { key: "k", models: ["gemini-2.5-flash-image"] } })).model).toBe("gemini/gemini-2.5-flash-image");
  });
  it("si todos fallan da el error de siempre", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    await expect(runImageChain([IMAGE_MODEL], "create", { prompt: "x" }, CF, { gemini: { key: "k", models: ["gemini-2.5-flash-image"] } })).rejects.toBeInstanceOf(ChainError);
  });
});
