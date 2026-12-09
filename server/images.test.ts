// Mon Pics: cadenas de modelos (normal + respaldos) con Cloudflare simulado.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChainError, DEFAULT_IMAGE_CHAINS, IMAGE_MODEL, IMG2IMG_MODEL, INPAINT_MODEL, normalizeImageSettings, requestBody, runImageChain, sniffMime, transformImage, generateImage } from "./images.js";

const CF = { accountId: "acc", token: "tok", base: "https://cf.test/client/v4" };
const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 7)]).toString("base64");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 1)]);
const SDXL = "@cf/bytedance/stable-diffusion-xl-lightning";
const DREAM = "@cf/lykon/dreamshaper-8-lcm";
afterEach(() => vi.unstubAllGlobals());

/** fetch simulado: por modelo, una respuesta (número = HTTP de error). */
function fakeCloudflare(plan: Record<string, number | "json" | "png" | "slow" | "huge">) {
  const calls: { model: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const model = url.split("/ai/run/")[1];
    calls.push({ model, body: JSON.parse(String(init.body)) });
    const p = plan[model];
    if (p === "slow") return new Promise<Response>((_, rej) => init.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    if (typeof p === "number") return new Response("error", { status: p });
    if (p === "png") return new Response(PNG, { status: 200, headers: { "content-type": "image/png" } });
    if (p === "huge") return new Response(Buffer.alloc(800_000, 3), { status: 200, headers: { "content-type": "image/png" } });
    return new Response(JSON.stringify({ result: { image: JPEG_B64 } }), { status: 200, headers: { "content-type": "application/json" } });
  }));
  return calls;
}

describe("normalizeImageSettings", () => {
  it("sin configuración usa los modelos normales", () => {
    const s = normalizeImageSettings(undefined);
    expect(s.chains).toEqual({ create: [IMAGE_MODEL], edit: [IMG2IMG_MODEL], inpaint: [INPAINT_MODEL] });
    expect(s.fluxSteps).toBe(4); expect(s.editSteps).toBe(20);
  });
  it("limpia ids inválidos, repetidos y limita a 6; una lista vacía vuelve al normal", () => {
    const s = normalizeImageSettings({ chains: { create: [SDXL, SDXL, "https://malo", "@cf/a/b", "@cf/a/c", "@cf/a/d", "@cf/a/e", "@cf/a/f", "@cf/a/g"], edit: [], inpaint: "x" }, fluxSteps: 99, editSteps: 1 });
    expect(s.chains.create).toEqual([SDXL, "@cf/a/b", "@cf/a/c", "@cf/a/d", "@cf/a/e", "@cf/a/f"]);
    expect(s.chains.edit).toEqual(DEFAULT_IMAGE_CHAINS.edit);
    expect(s.chains.inpaint).toEqual(DEFAULT_IMAGE_CHAINS.inpaint);
    expect(s.fluxSteps).toBe(8); expect(s.editSteps).toBe(5);
  });
});

describe("requestBody", () => {
  it("cada formato recibe sus parámetros", () => {
    expect(requestBody(IMAGE_MODEL, "create", { prompt: "p" }, { fluxSteps: 6 })).toEqual({ prompt: "p", steps: 6 });
    expect(requestBody(SDXL, "create", { prompt: "p" })).toEqual({ prompt: "p", width: 512, height: 512 });
    expect(requestBody("@cf/otro/modelo", "create", { prompt: "p" })).toEqual({ prompt: "p" });
    const edit = requestBody(IMG2IMG_MODEL, "edit", { prompt: "p", image: new Uint8Array([1, 2]), mask: new Uint8Array([9]), strength: 5 });
    expect(edit).toEqual({ prompt: "p", image: [1, 2], strength: 0.9, num_steps: 20 });
    expect(requestBody(INPAINT_MODEL, "inpaint", { prompt: "p", image: new Uint8Array([1]), mask: new Uint8Array([9]) }, { editSteps: 10 })).toMatchObject({ mask: [9], num_steps: 10 });
    expect(() => requestBody(IMG2IMG_MODEL, "edit", { prompt: "p" })).toThrow(/foto/);
  });
  it("reconoce el tipo real de la imagen", () => {
    expect(sniffMime(PNG)).toBe("image/png");
    expect(sniffMime(Buffer.from(JPEG_B64, "base64"))).toBe("image/jpeg");
  });
});

describe("runImageChain", () => {
  it("usa el modelo normal cuando funciona", async () => {
    const calls = fakeCloudflare({ [IMAGE_MODEL]: "json" });
    const r = await runImageChain([IMAGE_MODEL, SDXL], "create", { prompt: "pingüino" }, CF);
    expect(r.model).toBe(IMAGE_MODEL); expect(r.image.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(calls.map(c => c.model)).toEqual([IMAGE_MODEL]);
  });
  it("si el normal está ocupado o caído pasa al respaldo y registra los intentos", async () => {
    fakeCloudflare({ [IMAGE_MODEL]: 429, [SDXL]: 503, [DREAM]: "png" });
    const r = await runImageChain([IMAGE_MODEL, SDXL, DREAM], "create", { prompt: "pingüino" }, CF);
    expect(r.model).toBe(DREAM); expect(r.image.startsWith("data:image/png;base64,")).toBe(true);
    expect(r.attempts.map(a => [a.model, a.ok, a.status])).toEqual([[IMAGE_MODEL, false, 429], [SDXL, false, 503], [DREAM, true, 200]]);
  });
  it("una imagen demasiado grande o un modelo lento también pasan al siguiente", async () => {
    fakeCloudflare({ [IMAGE_MODEL]: "huge", [SDXL]: "slow", [DREAM]: "json" });
    const r = await runImageChain([IMAGE_MODEL, SDXL, DREAM], "create", { prompt: "x" }, CF, { maxChars: 900_000, perAttemptMs: 200, deadlineMs: 20_000 });
    expect(r.model).toBe(DREAM);
    expect(r.attempts[0]).toMatchObject({ status: 413, ok: false });
    expect(r.attempts[1]).toMatchObject({ ok: false, error: "tiempo agotado" });
  });
  it("401 (clave sin permiso) detiene la cadena: todos usan la misma cuenta", async () => {
    const calls = fakeCloudflare({ [IMAGE_MODEL]: 401, [SDXL]: "json" });
    await expect(runImageChain([IMAGE_MODEL, SDXL], "create", { prompt: "x" }, CF)).rejects.toBeInstanceOf(ChainError);
    expect(calls).toHaveLength(1);
  });
  it("si todos responden 400 se informa como texto rechazado", async () => {
    fakeCloudflare({ [IMAGE_MODEL]: 400, [SDXL]: 400 });
    const e = await runImageChain([IMAGE_MODEL, SDXL], "create", { prompt: "x" }, CF).catch(x => x) as ChainError;
    expect(e.rejected).toBe(true); expect(e.attempts).toHaveLength(2);
    fakeCloudflare({ [IMAGE_MODEL]: 400, [SDXL]: 500 });
    expect((await runImageChain([IMAGE_MODEL, SDXL], "create", { prompt: "x" }, CF).catch(x => x) as ChainError).rejected).toBe(false);
  });
  it("sin configuración de Cloudflare no intenta nada más", async () => {
    const calls = fakeCloudflare({});
    await expect(runImageChain([IMAGE_MODEL, SDXL], "create", { prompt: "x" }, null)).rejects.toBeInstanceOf(ChainError);
    expect(calls).toHaveLength(0);
  });
  it("las funciones antiguas siguen usando los modelos normales", async () => {
    const calls = fakeCloudflare({ [IMAGE_MODEL]: "json", [IMG2IMG_MODEL]: "png", [INPAINT_MODEL]: "png" });
    await generateImage("x", undefined, CF);
    await transformImage("x", new Uint8Array([1]), 0.5, undefined, undefined, CF);
    await transformImage("x", new Uint8Array([1]), 0.5, undefined, new Uint8Array([2]), CF);
    expect(calls.map(c => c.model)).toEqual([IMAGE_MODEL, IMG2IMG_MODEL, INPAINT_MODEL]);
    expect(calls[0].body).toEqual({ prompt: "x", steps: 4 });
  });
});
