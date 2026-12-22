// Mon Secretos contra Firestore real (emulador): se guarda solo lo cifrado, se abre con la contraseña correcta,
// los intentos fallidos bloquean y nadie más puede abrir tus secretos.
import { describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { deriveKeys, openSecret, sealSecret } from "../src/lib/secretCrypto";

const h = await import("../server/handlers.js");
const db = getFirestore();
const as = (uid: string, data: unknown) => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data, ip: "1.2.3.4" } as never);
const guest = (data: unknown) => ({ auth: { uid: "invSecretos", token: { firebase: { sign_in_provider: "anonymous" } } }, data } as never);
type Item = { id: string; name: string; salt: string; iter: number; triesLeft: number; lockedForMs: number };
const ITER = 100_000;

async function save(uid: string, name: string, text: string, pass: string) {
  const sealed = await sealSecret(text, pass, ITER);
  return (await h.monSecrets(as(uid, { op: "create", name, ...sealed })) as { item: Item }).item;
}
async function tryOpen(uid: string, item: Item, pass: string) {
  const { key, verifier } = await deriveKeys(pass, item.salt, item.iter);
  const r = await h.monSecrets(as(uid, { op: "unlock", id: item.id, verifier })) as { iv: string; ct: string };
  return openSecret(key, r.iv, r.ct);
}

describe("Mon Secretos (emulador)", () => {
  it("guarda cifrado y abre solo con la contraseña correcta", async () => {
    const item = await save("ana", "Caja fuerte", "La combinación es 4321", "Correcta#2026");
    const doc = (await db.doc(`users/ana/vault/${item.id}`).get()).data()!;
    expect(JSON.stringify(doc)).not.toContain("4321");
    expect(JSON.stringify(doc)).not.toContain("Correcta#2026");
    const list = (await h.monSecrets(as("ana", { op: "list" })) as { items: Item[] }).items;
    expect(list.map(i => i.name)).toContain("Caja fuerte");
    expect(JSON.stringify(list)).not.toContain(doc.ct as string);
    expect(await tryOpen("ana", item, "Correcta#2026")).toBe("La combinación es 4321");
    await expect(tryOpen("ana", item, "incorrecta1")).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("bloquea tras 5 intentos fallidos, también con la contraseña correcta", async () => {
    const item = await save("beto", "Wifi", "clave-del-wifi", "Correcta#2026");
    for (let i = 0; i < 4; i++) await expect(tryOpen("beto", item, `mala${i}xx`)).rejects.toMatchObject({ code: "permission-denied" });
    await expect(tryOpen("beto", item, "mala5xx")).rejects.toMatchObject({ code: "resource-exhausted" });
    await expect(tryOpen("beto", item, "Correcta#2026")).rejects.toMatchObject({ code: "resource-exhausted" });
    const list = (await h.monSecrets(as("beto", { op: "list" })) as { items: Item[] }).items;
    expect(list.find(i => i.id === item.id)!.lockedForMs).toBeGreaterThan(0);
  });

  it("otra persona no puede abrirlo ni verlo; sin cuenta no se puede usar", async () => {
    const item = await save("carla", "Diario", "hoy fue un buen día", "Correcta#2026");
    await expect(tryOpen("dani", item, "Correcta#2026")).rejects.toMatchObject({ code: "not-found" });
    const list = (await h.monSecrets(as("dani", { op: "list" })) as { items: Item[] }).items;
    expect(list.some(i => i.id === item.id)).toBe(false);
    await expect(h.monSecrets(guest({ op: "list" }))).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("borra el secreto", async () => {
    const item = await save("eli", "Borrar", "temporal", "Correcta#2026");
    await h.monSecrets(as("eli", { op: "delete", id: item.id }));
    expect((await db.doc(`users/eli/vault/${item.id}`).get()).exists).toBe(false);
  });
});
