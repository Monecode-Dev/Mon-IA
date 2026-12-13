// Publicaciones: nombres cortos de apps (/a/mi-juego) y galería pública, contra Firestore real (emulador).
import { beforeAll, describe, expect, it } from "vitest";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const h = await import("../server/handlers.js");
const db = getFirestore();
const as = (uid: string | null, data: unknown, ip = "1.2.3.4") => ({ auth: uid ? { uid, token: { firebase: { sign_in_provider: "google.com" } } } : null, data, ip } as never);
const html = "<!doctype html><html><body><h1>Hola desde Mon Code</h1></body></html>";
const later = Timestamp.fromMillis(Date.now() + 30 * 86400_000);
const publish = (uid: string, extra: Record<string, unknown>) =>
  h.publishApp(as(uid, { html, name: "Mi juego", source: "proj1", ...extra })) as Promise<{ id: string; url: string }>;

beforeAll(async () => {
  await db.doc("config/public").set({ apps: { publish: true } }, { merge: true });
  await db.doc("users/pubA").set({ plan: "max", planExpiresAt: later, displayName: "Ana" });
  await db.doc("users/pubB").set({ plan: "max", planExpiresAt: later, displayName: "Beto" });
});

describe("nombres cortos de apps", () => {
  it("los enlaces viejos siguen abriendo tras muchos cambios de nombre", async () => {
    const first = await publish("pubA", {});
    expect(first.id).toMatch(/^[A-Za-z0-9]{20}$/); // primera vez sin nombre: letras al azar
    const names = ["juego-uno", "juego-dos", "juego-tres", "juego-cuatro", "juego-cinco"];
    for (const slug of names) expect((await publish("pubA", { slug })).id).toBe(slug);
    // Cada dirección anterior lleva directo a la última (antes, tras 4 cambios, la primera dejaba de abrir).
    for (const old of [first.id, ...names.slice(0, -1)]) {
      expect((await db.doc(`publishedApps/${old}`).get()).get("aliasOf")).toBe("juego-cinco");
      expect((await h.appManifest(old))?.start_url).toBe("/a/juego-cinco");
    }
    // Volver a un nombre anterior propio también funciona.
    expect((await publish("pubA", { slug: "juego-uno" })).id).toBe("juego-uno");
    expect((await h.appManifest(first.id))?.start_url).toBe("/a/juego-uno");
    expect((await db.doc("publishedApps/juego-uno").get()).get("aliasOf")).toBeUndefined();
  });
  it("no deja tomar el nombre de otra persona y sugiere otro libre", async () => {
    const e = await publish("pubB", { slug: "juego-uno", source: "otro" }).catch(x => x) as { code: string; details: { suggestion: string } };
    expect(e.code).toBe("already-exists"); expect(e.details.suggestion).toBe("juego-uno-2");
    const c = await h.checkAppSlug(as("pubB", { slug: "juego-uno" })) as { ok: boolean; reason: string };
    expect(c).toMatchObject({ ok: false, reason: "taken" });
    expect(await h.checkAppSlug(as("pubA", { slug: "juego-uno", source: "proj1" }))).toEqual({ ok: true });
  });
  it("un nombre reservado ofrece otro en vez de decir que está mal escrito", async () => {
    expect(await h.checkAppSlug(as("pubB", { slug: "admin" }))).toEqual({ ok: false, reason: "taken", suggestion: "admin-2" });
    const e = await publish("pubB", { slug: "admin", source: "otro" }).catch(x => x) as { code: string; details: { suggestion: string } };
    expect(e.code).toBe("already-exists"); expect(e.details.suggestion).toBe("admin-2");
    expect((await h.checkAppSlug(as("pubB", { slug: "Mal Nombre!" })) as { reason: string }).reason).toBe("bad");
  });
  it("despublicar borra también sus atajos", async () => {
    await h.unpublishApp(as("pubA", { id: "juego-uno" }));
    const left = await db.collection("publishedApps").where("owner", "==", "pubA").get();
    expect(left.size).toBe(0);
  });
});

describe("galería y reportes", () => {
  it("una app listada aparece sin el UID de quien la publicó", async () => {
    const r = await publish("pubB", { slug: "mi-app-beto", source: "pB", listed: true, category: "juego" });
    const list = await h.listPublications(as(null, { kind: "app" })) as { items: { app: Record<string, unknown>[] } };
    const e = list.items.app.find(x => x.id === r.id)!;
    expect(e).toMatchObject({ title: "Mi juego", ownerName: "Beto", cat: "juego", mine: false });
    expect(e.owner).toBeUndefined();
  });
  it("no se puede reportar algo que no está en la galería (no se crean reportes basura)", async () => {
    await expect(h.reportPublication(as(null, { kind: "video", id: "noExisteNada123" }))).rejects.toThrow(/ya no está/);
    expect((await db.doc("pubReports/video_noExisteNada123").get()).exists).toBe(false);
  });
  it("3 reportes de personas distintas la ocultan; repetir no suma", async () => {
    for (const who of ["r1", "r1", "r2"]) await h.reportPublication(as(who, { kind: "app", id: "mi-app-beto", reason: "spam" }));
    let list = await h.listPublications(as(null, { kind: "app" })) as { items: { app: { id: string }[] } };
    expect(list.items.app.some(x => x.id === "mi-app-beto")).toBe(true);
    await h.reportPublication(as(null, { kind: "app", id: "mi-app-beto" }, "9.9.9.9"));
    list = await h.listPublications(as("pubA", { kind: "app" })) as typeof list;
    expect(list.items.app.some(x => x.id === "mi-app-beto")).toBe(false);
  });
});
