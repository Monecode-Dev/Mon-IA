// Mon Pics: cadenas de modelos (normal + respaldos) con Cloudflare simulado.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChainError, DEFAULT_IMAGE_CHAINS, EDIT_BACKUP_MODEL, EDIT_MODEL, IMAGE_MODEL, INPAINT_MODEL, KLEIN_4B, KLEIN_9B, RETIRED_IMAGE_MODELS, changeWords, flux2Form, imageSize, normalizeImageSettings, outputSize, requestBody, runImageChain, shrinkIfHuge, sniffMime, transformImage, generateImage } from "./images.js";

const CF = { accountId: "acc", token: "tok", base: "https://cf.test/client/v4" };
const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 7)]).toString("base64");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 1)]);
// Modelos escritos a mano (formato «generic»): sirven para probar la cadena sin depender del catálogo.
const SDXL = "@cf/prueba/respaldo-a";
const DREAM = "@cf/prueba/respaldo-b";
const OLD_IMG2IMG = "@cf/runwayml/stable-diffusion-v1-5-img2img";
/** JPEG mínimo con cabecera SOF0 de 384×512 (alto 512, ancho 384). */
const JPEG_384x512 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x02, 0x00, 0x01, 0x80, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
afterEach(() => vi.unstubAllGlobals());

/** fetch simulado: por modelo, una respuesta (número = HTTP de error; [HTTP, código] = error con el JSON de Cloudflare). */
function fakeCloudflare(plan: Record<string, number | [number, number] | "json" | "png" | "slow" | "huge">) {
  const calls: { model: string; body: Record<string, unknown>; multipart: boolean; headers: Record<string, string> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const model = url.split("/ai/run/")[1];
    const multipart = init.body instanceof FormData;
    const body = multipart ? Object.fromEntries([...(init.body as FormData).entries()].map(([k, v]) => [k, typeof v === "string" ? v : `archivo:${(v as Blob).type}`])) : JSON.parse(String(init.body));
    calls.push({ model, body, multipart, headers: init.headers as Record<string, string> });
    const p = plan[model];
    if (p === "slow") return new Promise<Response>((_, rej) => init.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    if (Array.isArray(p)) return new Response(JSON.stringify({ success: false, errors: [{ code: p[1], message: `error ${p[1]} del modelo` }], result: null }), { status: p[0], headers: { "content-type": "application/json" } });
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
    // El 4B (barato, ~110 neuronas) va primero; el 9B (~1 400) queda de respaldo.
    expect(s.chains).toEqual({ create: [KLEIN_4B, IMAGE_MODEL], edit: [KLEIN_4B, KLEIN_9B], inpaint: [KLEIN_4B, KLEIN_9B] });
    expect(s.fluxSteps).toBe(4); expect(s.editSteps).toBe(20);
  });
  it("limpia ids inválidos, repetidos y limita a 6; una lista vacía vuelve al normal", () => {
    const s = normalizeImageSettings({ chains: { create: [SDXL, SDXL, "https://malo", "@cf/a/b", "@cf/a/c", "@cf/a/d", "@cf/a/e", "@cf/a/f", "@cf/a/g"], edit: [], inpaint: "x" }, fluxSteps: 99, editSteps: 1 });
    expect(s.chains.create).toEqual([SDXL, "@cf/a/b", "@cf/a/c", "@cf/a/d", "@cf/a/e", "@cf/a/f"]);
    expect(s.chains.edit).toEqual(DEFAULT_IMAGE_CHAINS.edit);
    expect(s.chains.inpaint).toEqual(DEFAULT_IMAGE_CHAINS.inpaint);
    expect(s.fluxSteps).toBe(8); expect(s.editSteps).toBe(5);
  });
  it("quita los modelos que Cloudflare retiró, aunque sigan guardados en el panel", () => {
    expect(RETIRED_IMAGE_MODELS.has(OLD_IMG2IMG)).toBe(true);
    const s = normalizeImageSettings({ chains: { create: [IMAGE_MODEL, "@cf/bytedance/stable-diffusion-xl-lightning"], edit: [OLD_IMG2IMG], inpaint: ["@cf/runwayml/stable-diffusion-v1-5-inpainting", EDIT_BACKUP_MODEL] } });
    // Sin el retirado queda [schnell], que era la cadena predeterminada vieja: pasa a la nueva.
    expect(s.chains.create).toEqual(DEFAULT_IMAGE_CHAINS.create);
    expect(s.chains.edit).toEqual(DEFAULT_IMAGE_CHAINS.edit);
    expect(s.chains.inpaint).toEqual([EDIT_BACKUP_MODEL]);
  });
  it("las cadenas predeterminadas viejas guardadas en el panel pasan a las nuevas; las elegidas a mano se respetan", () => {
    const old = normalizeImageSettings({ chains: { create: [IMAGE_MODEL], edit: [KLEIN_9B, KLEIN_4B], inpaint: [KLEIN_9B, KLEIN_4B] } });
    expect(old.chains).toEqual(DEFAULT_IMAGE_CHAINS);
    const mine = normalizeImageSettings({ chains: { create: [KLEIN_9B], edit: [KLEIN_9B], inpaint: [KLEIN_4B, KLEIN_9B, IMAGE_MODEL] } });
    expect(mine.chains).toEqual({ create: [KLEIN_9B], edit: [KLEIN_9B], inpaint: [KLEIN_4B, KLEIN_9B, IMAGE_MODEL] });
  });
});

describe("requestBody", () => {
  it("cada formato recibe sus parámetros", () => {
    expect(requestBody(IMAGE_MODEL, "create", { prompt: "p" }, { fluxSteps: 6 })).toEqual({ prompt: "p", steps: 6 });
    expect(requestBody("@cf/otro/modelo", "create", { prompt: "p" })).toEqual({ prompt: "p" });
    const edit = requestBody("@cf/otro/modelo", "edit", { prompt: "p", image: new Uint8Array([1, 2]), mask: new Uint8Array([9]), strength: 5 });
    expect(edit).toEqual({ prompt: "p", image: [1, 2], strength: 0.9 });
    expect(requestBody("@cf/otro/modelo", "inpaint", { prompt: "p", image: new Uint8Array([1]), mask: new Uint8Array([9]) })).toMatchObject({ mask: [9] });
    expect(() => requestBody("@cf/otro/modelo", "edit", { prompt: "p" })).toThrow(/foto/);
  });
  it("FLUX.2 recibe un formulario con la foto y medidas múltiplo de 16", () => {
    expect(imageSize(JPEG_384x512)).toEqual({ width: 384, height: 512 });
    expect(imageSize(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 2, 0, 0, 0, 1, 0x2c]), Buffer.alloc(8)]))).toEqual({ width: 512, height: 300 });
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
    const create = Object.fromEntries(flux2Form("create", { prompt: "p" }).entries());
    expect(create).toEqual({ prompt: "p", width: "1024", height: "1024" });
    expect(Object.fromEntries(flux2Form("create", { prompt: "p", aspect: "vertical" }).entries())).toMatchObject({ width: "768", height: "1344" });
    expect(Object.fromEntries(flux2Form("create", { prompt: "p", aspect: "horizontal" }).entries())).toMatchObject({ width: "1344", height: "768" });
    const edit = flux2Form("edit", { prompt: "ponle sombrero", image: JPEG_384x512 });
    expect(edit.get("prompt")).toBe("Edit this photo: ponle sombrero Keep the same subject, identity, pose, composition, colors, lighting and background; change only what is asked.");
    expect((edit.get("input_image_0") as Blob).type).toBe("image/jpeg");
    // Misma proporción que la foto (3:4), con el lado largo en 1024 px: ya no se aplasta ni sale chica.
    expect([edit.get("width"), edit.get("height")]).toEqual(["768", "1024"]);
    const inpaint = flux2Form("inpaint", { prompt: "gafas", image: JPEG_384x512, mask: new Uint8Array([9]), area: "the upper left part of the photo" });
    expect(String(inpaint.get("prompt"))).toMatch(/Keep everything else/);
    expect(String(inpaint.get("prompt"))).toMatch(/^Edit this photo only in the upper left part of the photo: gafas/);
    expect(inpaint.has("input_image_1")).toBe(false);
    expect(() => flux2Form("edit", { prompt: "p" })).toThrow(/foto/);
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
  it("un 403 sin código propio del modelo también detiene la cadena", async () => {
    const calls = fakeCloudflare({ [EDIT_MODEL]: 403, [EDIT_BACKUP_MODEL]: "json" });
    const e = await runImageChain([EDIT_MODEL, EDIT_BACKUP_MODEL], "edit", { prompt: "x", image: JPEG_384x512 }, CF).catch(x => x) as ChainError;
    expect(e).toBeInstanceOf(ChainError); expect(calls).toHaveLength(1);
  });
  it("un modelo retirado (410, 5028 o 5018) o de pago (5035) pasa al respaldo y guarda el motivo real", async () => {
    const calls = fakeCloudflare({ [OLD_IMG2IMG]: [403, 5018], [SDXL]: [410, 5028], [DREAM]: [403, 5035], [EDIT_MODEL]: "json" });
    const r = await runImageChain([OLD_IMG2IMG, SDXL, DREAM, EDIT_MODEL], "edit", { prompt: "x", image: JPEG_384x512 }, CF);
    expect(r.model).toBe(EDIT_MODEL);
    expect(r.attempts.slice(0, 3).map(a => [a.status, a.code])).toEqual([[403, 5018], [410, 5028], [403, 5035]]);
    expect(r.attempts[1].error).toMatch(/\(código 5028\): error 5028 del modelo/);
    const flux = calls.find(c => c.model === EDIT_MODEL)!;
    expect(flux.multipart).toBe(true); expect(flux.headers["Content-Type"]).toBeUndefined();
    expect(flux.body).toMatchObject({ prompt: "Edit this photo: x Keep the same subject, identity, pose, composition, colors, lighting and background; change only what is asked.", input_image_0: "archivo:image/jpeg", width: "768", height: "1024" });
  });
  it("se acabó el cupo gratis del día (4006): no prueba más modelos de Cloudflare y pasa a Gemini", async () => {
    const calls = fakeCloudflare({ [KLEIN_4B]: [429, 4006], [IMAGE_MODEL]: "json" });
    const e = await runImageChain([KLEIN_4B, IMAGE_MODEL], "create", { prompt: "x" }, CF).catch(x => x) as ChainError;
    expect(e).toBeInstanceOf(ChainError); expect(e.quota).toBe(true);
    expect(calls.map(c => c.model)).toEqual([KLEIN_4B]);
  });
  it("con fotos de referencia solo usa modelos FLUX.2 y las manda como input_image_N", async () => {
    const calls = fakeCloudflare({ [KLEIN_4B]: "json" });
    const r = await runImageChain([IMAGE_MODEL, KLEIN_4B], "create", { prompt: "the character from the reference image surfing", refs: [JPEG_384x512, JPEG_384x512], aspect: "vertical" }, CF);
    expect(r.model).toBe(KLEIN_4B); expect(calls.map(c => c.model)).toEqual([KLEIN_4B]);
    expect(calls[0].body).toMatchObject({ input_image_0: "archivo:image/jpeg", input_image_1: "archivo:image/jpeg", width: "768", height: "1344" });
    expect(String(calls[0].body.prompt)).toMatch(/^Use the reference images to keep exactly the same character/);
    // Si la cadena solo tiene modelos que no reciben fotos, se usan los FLUX.2.
    const c2 = fakeCloudflare({ [KLEIN_4B]: "json" });
    await runImageChain([IMAGE_MODEL], "create", { prompt: "p", refs: [JPEG_384x512] }, CF);
    expect(c2.map(c => c.model)).toEqual([KLEIN_4B]);
  });
  it("cuánto cambiar la foto se dice con palabras y las medidas de salida conservan la proporción", () => {
    expect(changeWords(0.3)).toMatch(/subtle/); expect(changeWords(0.85)).toMatch(/bold/); expect(changeWords(0.5)).toBe("");
    expect(outputSize(288, 512)).toEqual({ width: 576, height: 1024 });
    expect(outputSize(512, 512)).toEqual({ width: 1024, height: 1024 });
    expect(outputSize(4000, 100)).toEqual({ width: 1024, height: 256 });
  });
  it("una imagen enorme se pasa a JPEG antes de descartarla; si ya cabe, no se toca", async () => {
    expect(await shrinkIfHuge("data:image/png;base64,AAAA", 100)).toBe("data:image/png;base64,AAAA");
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
    const calls = fakeCloudflare({ [IMAGE_MODEL]: "json", [EDIT_MODEL]: "json" });
    await generateImage("x", undefined, CF);
    await transformImage("x", JPEG_384x512, 0.5, undefined, undefined, CF);
    await transformImage("x", JPEG_384x512, 0.5, undefined, new Uint8Array([2]), CF);
    expect(calls.map(c => c.model)).toEqual([IMAGE_MODEL, EDIT_MODEL, INPAINT_MODEL]);
    expect(calls[0].body).toEqual({ prompt: "x", steps: 4 });
  });
});
