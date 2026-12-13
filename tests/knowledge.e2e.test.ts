// Migración del canon 1.6.7 y recuperación contra Firestore real (emulador):  npm run test:e2e
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.MON_ADMIN_BOOTSTRAP_UID = "owner";
const h = await import("../server/handlers.js");
const owner = (data: unknown = {}) => ({ auth: { uid: "owner", token: { admin: true } }, data } as never);
const old = JSON.parse(readFileSync("docs/enciclopedia-clan-peluche-2026-12-08-actualizada.json", "utf8")).entries as Record<string, unknown>[];
const delta = JSON.parse(readFileSync("docs/enciclopedia-clan-peluche-1.6.7-delta.json", "utf8")).entries as Record<string, unknown>[];

describe("canon 1.6.7 sobre la base de datos del propietario", () => {
  it("migra sin pisar ediciones, conserva imágenes y recupera sistemas completos", async () => {
    const db = getFirestore();
    // Los ficheros e2e comparten el emulador: se parte de una base vacía para que las cuentas no incluyan datos de otras pruebas.
    const host = process.env.FIRESTORE_EMULATOR_HOST, project = process.env.GCLOUD_PROJECT;
    if (!host || !project) throw new Error("Esta prueba solo corre contra el emulador de Firestore.");
    const wipe = await fetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
    if (!wipe.ok) throw new Error(`No se pudo vaciar el emulador: HTTP ${wipe.status}`);
    // Estado de partida: el export de diciembre (68 entradas, con sus términos de búsqueda antiguos).
    for (const e of old) await db.doc(`knowledge/${e.id}`).set({ ...e, imageIds: e.id === "mone" ? ["img-mone"] : [], version: 1 });
    await db.doc("knowledge/don-ardilla").update({ description: "Texto que el propietario editó a mano." });

    await expect(h.adminKnowledgeSeed({ auth: { uid: "intruso", token: { admin: true } }, data: {} } as never)).rejects.toThrow(/propietario/);
    const r = await h.adminKnowledgeSeed(owner()) as { created: number; updated: number; unchanged: number; review: string[]; total: number; reindexed: number };
    expect(r.total).toBe(122);
    expect(r.created).toBe(54);
    expect(r.review).toEqual(["don-ardilla"]);
    expect(r.created + r.updated + r.unchanged + r.review.length).toBe(122);
    expect((await db.collection("knowledge").count().get()).data().count).toBe(122);
    expect((await db.doc("knowledge/don-ardilla").get()).data()!.description).toBe("Texto que el propietario editó a mano.");
    expect((await db.doc("knowledge/mone").get()).data()!.imageIds).toEqual(["img-mone"]);
    expect((await db.doc("knowledge/rangos-kunan").get()).data()!.description).not.toMatch(/pendientes de información/);
    expect((await db.doc("knowledge/rangos-kunan").get()).data()!.tags).toContain("trabajador");

    // Repetir no cambia nada.
    const again = await h.adminKnowledgeSeed(owner()) as typeof r;
    expect([again.created, again.updated]).toEqual([0, 0]);

    // Índice en un solo documento.
    const idx = await h.knowledgeInternals.loadKnowledgeIndex();
    expect(idx).toMatch(/Rangos y jerarquías: .*Calamidad/);

    // Recuperación con consultas reales de Firestore.
    const ranks = await h.knowledgeInternals.retrieveKnowledge("Explícame todos los rangos");
    for (const id of ["rangos-kunan", "rango-calamidad", "rango-dios", "rango-grado-7", "rango-trabajador", "subniveles-rangos", "estadisticas-evaluacion-kunan"]) expect(ranks.hits).toContain(id);
    const masters = await h.knowledgeInternals.retrieveKnowledge("¿Quiénes son los ocho maestros?");
    for (const id of ["mone", "zorry", "leopardito", "mone-telarana", "mone-chocolate", "cremita", "ice-mone", "don-ardilla"]) expect(masters.hits).toContain(id);
    const flash = await h.knowledgeInternals.retrieveKnowledge("¿Cómo funciona Black Flash?");
    expect(flash.context).toContain("0.000000001");

    // Importar el delta con «sobrescribir» actualiza la entrada editada y no pierde imágenes.
    const imp = await h.adminKnowledgeImport(owner({ entries: delta, mode: "overwrite" })) as { created: number; updated: number; errors: string[] };
    expect(imp.errors).toEqual([]);
    expect(imp.created + imp.updated).toBe(delta.length);
    expect((await db.doc("knowledge/don-ardilla").get()).data()!.description).toMatch(/sexto maestro/);
    expect((await db.doc("knowledge/mone").get()).data()!.imageIds).toEqual(expect.arrayContaining(["img-mone"])); // se suman, nunca se pierden
  }, 120_000);
});
