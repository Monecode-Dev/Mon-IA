// Mon Pics: modelos normal + respaldo configurables desde el panel, contra Firestore (emulador):  npm run test:e2e
import { afterEach, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.CLOUDFLARE_ACCOUNT_ID = "acc"; process.env.CLOUDFLARE_AI_TOKEN = "tok";
const h = await import("../server/handlers.js");
const { IMAGE_MODEL, EDIT_MODEL, EDIT_BACKUP_MODEL, DEFAULT_IMAGE_CHAINS } = await import("../server/images.js");
const db = getFirestore();
// Respaldo de prueba para crear imágenes (en el catálogo, no retirado).
const SDXL = EDIT_BACKUP_MODEL;
const user = (data: unknown, uid = "pics1") => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data } as never);
const admin = (data: unknown = {}) => ({ auth: { uid: "admin1", token: { admin: true } }, data } as never);
const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300, 7)]).toString("base64");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 1)]);
afterEach(() => vi.unstubAllGlobals());

function fakeCloudflare(plan: Record<string, number | "json" | "png">) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const model = url.split("/ai/run/")[1]; calls.push(model);
    const p = plan[model];
    if (typeof p === "number") return new Response("error", { status: p });
    if (p === "png") return new Response(PNG, { status: 200, headers: { "content-type": "image/png" } });
    return new Response(JSON.stringify({ result: { image: JPEG_B64 } }), { status: 200, headers: { "content-type": "application/json" } });
  }));
  return calls;
}

describe("Mon Pics con respaldos", () => {
  it("el panel muestra los modelos normales cuando no hay configuración", async () => {
    const r = await h.adminImageModels(admin()) as { settings: { chains: Record<string, string[]> }; customized: boolean; catalog: { id: string }[]; configured: boolean };
    expect(r.customized).toBe(false); expect(r.configured).toBe(true);
    // Los modelos normales son los de DEFAULT_IMAGE_CHAINS (FLUX.2 klein 4B primero desde el 18 dic).
    expect(r.settings.chains.create).toEqual(DEFAULT_IMAGE_CHAINS.create); expect(r.settings.chains.edit).toEqual(DEFAULT_IMAGE_CHAINS.edit);
    expect(r.catalog.map(m => m.id)).toContain(SDXL);
    await expect(h.adminImageModels(user({}))).rejects.toThrow();
  });
  it("si el normal falla, crea la imagen con el respaldo guardado y lo registra", async () => {
    await expect(h.adminSetImageModels(admin({ chains: { create: [IMAGE_MODEL, "no válido"] } }))).rejects.toThrow(/inválido/);
    await h.adminSetImageModels(admin({ chains: { create: [IMAGE_MODEL, SDXL] }, fluxSteps: 6 }));
    const calls = fakeCloudflare({ [IMAGE_MODEL]: 503, [SDXL]: "png" });
    const { id } = await h.generatePicture(user({ prompt: "Pingüi en la playa" })) as { id: string };
    expect(calls).toEqual([IMAGE_MODEL, SDXL]);
    const pic = (await db.doc(`users/pics1/pics/${id}`).get()).data()!;
    expect(pic).toMatchObject({ model: "Mon-2.4-Picture", engine: SDXL, fallback: true });
    expect(String(pic.image).startsWith("data:image/png;base64,")).toBe(true);
    const info = await h.adminImageModels(admin()) as { status: { model: string; ok: number; fail: number; lastStatus: number }[]; usedToday: number; settings: { fluxSteps: number } };
    expect(info.settings.fluxSteps).toBe(6);
    expect(info.status.find(s => s.model === IMAGE_MODEL)).toMatchObject({ fail: 1, lastStatus: 503 });
    expect(info.status.find(s => s.model === SDXL)).toMatchObject({ ok: 1 });
    expect(info.usedToday).toBeGreaterThanOrEqual(1);
  });
  it("si todos fallan devuelve el cupo y explica qué pasó", async () => {
    fakeCloudflare({ [IMAGE_MODEL]: 503, [SDXL]: 500 });
    const e = await h.generatePicture(user({ prompt: "Pingüi en la nieve" }, "pics2")).catch(x => x) as { message: string; details: { kind: string; skipped: string[] } };
    expect(e.details.kind).toBe("providers"); expect(e.details.skipped).toHaveLength(2);
    expect((await db.doc(`userUsage/pics2_img${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`).get()).data()?.images ?? 0).toBe(0);
    fakeCloudflare({ [IMAGE_MODEL]: 400, [SDXL]: 400 });
    await expect(h.generatePicture(user({ prompt: "algo rechazado" }, "pics2"))).rejects.toMatchObject({ details: { kind: "image_rejected" } });
  });
  it("probar un modelo desde el panel devuelve la imagen o el error", async () => {
    fakeCloudflare({ [SDXL]: "png" });
    const ok = await h.adminTestImageModel(admin({ model: SDXL, task: "create" })) as { ok: boolean; image: string; fits: boolean };
    expect(ok.ok).toBe(true); expect(ok.fits).toBe(true); expect(ok.image.startsWith("data:image/png")).toBe(true);
    fakeCloudflare({ [SDXL]: 404 });
    expect(await h.adminTestImageModel(admin({ model: SDXL, task: "create" }))).toMatchObject({ ok: false, status: 404 });
    await expect(h.adminTestImageModel(admin({ model: SDXL, task: "edit" }))).rejects.toThrow(/foto/);
  });
  it("restaurar vuelve a los modelos normales", async () => {
    await h.adminSetImageModels(admin({ reset: true }));
    const r = await h.adminImageModels(admin()) as { customized: boolean; settings: { chains: Record<string, string[]> } };
    expect(r.customized).toBe(false); expect(r.settings.chains.create).toEqual(DEFAULT_IMAGE_CHAINS.create);
  });
});
