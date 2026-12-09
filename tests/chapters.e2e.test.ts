// Capítulos en una categoría personalizada contra Firestore real (emulador):  npm run test:e2e
// Flujo del panel: crear la categoría «Series y capítulos», guardar capítulos, preguntar, editar y borrar.
import { describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.MON_ADMIN_BOOTSTRAP_UID = "owner";
const h = await import("../server/handlers.js");
const owner = (data: unknown = {}) => ({ auth: { uid: "owner", token: { admin: true } }, data } as never);
const ask = (q: string) => h.knowledgeInternals.retrieveKnowledge(q);

const CAP = `Al principio, Pipo el mapache encuentra una carta sellada con cera azul en el buzón del faro.

En medio del episodio, la farera Ondina lee la carta y dice: «Quien encienda el faro al revés abrirá la puerta del mar». Pipo enciende el faro al revés por accidente.

Al final, la puerta del mar se abre y sale una tortuga gigante llamada Marea que pide ayuda para encontrar a sus crías.`;
const filler = Array.from({ length: 160 }, (_, i) => `Párrafo ${i}: las gaviotas del muelle contaron ${i * 3} barcos pesqueros y el cocinero preparó sopa de algas para ${i % 9} marineros.`);
filler.splice(80, 0, "Justo entonces el contramaestre Rufo admite que robó el catalejo dorado para vendérselo al pirata Coral.");
const LARGO = filler.join("\n\n");

describe("capítulos en una categoría personalizada (Firestore)", () => {
  it("guarda la descripción completa, la fragmenta y Mon IA recupera el contenido", async () => {
    const db = getFirestore();
    await h.adminKnowledgeCategories(owner({ extra: ["Series y capítulos"] }));
    await h.adminKnowledgeSave(owner({ isNew: true, entry: { id: "ep-1-el-faro", name: "Episodio 1: El Faro al Revés", category: "Series y capítulos", status: "canon", description: CAP } }));
    await h.adminKnowledgeSave(owner({ isNew: true, entry: { id: "ep-2-el-catalejo", name: "Episodio 2: El Catalejo", category: "Series y capítulos", status: "canon", description: LARGO } }));

    const doc = (await db.doc("knowledge/ep-2-el-catalejo").get()).data()!;
    expect(doc.description).toBe(LARGO); // completa, sin cortar (> 8.000 caracteres)
    expect(LARGO.length).toBeGreaterThan(15_000);
    expect(doc.chunkCount).toBeGreaterThan(8);
    const chunks = await db.collection("knowledgeChunks").where("entryId", "==", "ep-2-el-catalejo").get();
    expect(chunks.size).toBe(doc.chunkCount);

    // Sin decir el título: dato del medio del capítulo corto y del medio del largo.
    expect((await ask("¿Qué dijo la farera Ondina al leer la carta?")).context).toContain("Quien encienda el faro al revés abrirá la puerta del mar");
    const robo = await ask("¿Quién robó el catalejo dorado y para quién?");
    expect(robo.hits[0]).toBe("ep-2-el-catalejo");
    expect(robo.context).toContain("vendérselo al pirata Coral");
    expect((await ask("¿Cómo termina el episodio del faro al revés?")).context).toContain("tortuga gigante llamada Marea");
    expect((await ask("¿Qué capítulos hay en la serie?")).hits).toEqual(expect.arrayContaining(["ep-1-el-faro", "ep-2-el-catalejo"]));
  });

  it("al editar se reescriben los fragmentos y al borrar desaparecen", async () => {
    const db = getFirestore();
    const v = Number((await db.doc("knowledge/ep-2-el-catalejo").get()).data()!.version);
    await h.adminKnowledgeSave(owner({ expectedVersion: v, entry: { id: "ep-2-el-catalejo", name: "Episodio 2: El Catalejo", category: "Series y capítulos", status: "canon", description: "Versión corta: el catalejo dorado aparece en la bodega." } }));
    const after = await db.collection("knowledgeChunks").where("entryId", "==", "ep-2-el-catalejo").get();
    expect(after.size).toBe(1);
    expect((await ask("¿Dónde aparece el catalejo dorado?")).context).toContain("aparece en la bodega");
    await h.adminKnowledgeDelete(owner({ id: "ep-2-el-catalejo" }));
    expect((await db.collection("knowledgeChunks").where("entryId", "==", "ep-2-el-catalejo").get()).size).toBe(0);
  });

  it("las fichas guardadas antes del arreglo (sin fragmentos) se fragmentan solas", async () => {
    const db = getFirestore();
    // Así quedó el capítulo del propietario: guardado con la versión anterior, sin fragmentos.
    await db.doc("knowledge/ep-9-antiguo").set({ id: "ep-9-antiguo", name: "Episodio 9: Antiguo", aliases: [], tags: [], relations: [], sources: "", imageIds: [], category: "Series y capítulos", status: "canon", description: "En este episodio la cocinera Brisa esconde la receta secreta del pastel de bellotas dentro de una tetera rota.", searchTokens: ["episodio 9 antiguo", "episodio", "antiguo"], version: 1 });
    await db.doc("config/knowledgeIndex").set({ chunksReady: 0 }, { merge: true });
    await h.knowledgeInternals.ensureChunks();
    expect((await db.doc("knowledge/ep-9-antiguo").get()).data()!.chunkCount).toBe(1);
    expect((await ask("¿Dónde escondió Brisa la receta del pastel de bellotas?")).context).toContain("dentro de una tetera rota");
  });
});
