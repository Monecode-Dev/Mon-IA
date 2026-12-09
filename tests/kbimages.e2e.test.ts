// Imágenes de la enciclopedia contra Firestore (emulador):  npm run test:e2e
import { describe, expect, it } from "vitest";

process.env.MON_ADMIN_BOOTSTRAP_UID = "owner";
const h = await import("../server/handlers.js");
const owner = (data: unknown = {}) => ({ auth: { uid: "owner", token: { admin: true } }, data } as never);
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const save = (id: string, name: string, description: string) => h.adminKnowledgeSave(owner({ isNew: true, entry: { id, name, category: "Personajes", status: "canon", description } }));

describe("cada foto con su ficha", () => {
  it("preguntar por Pingüi no trae la foto de Mone", async () => {
    await save("zz-mone", "Monezz", "Monezz es la líder y amiga de Pinguizz.");
    await save("zz-pingui", "Pinguizz", "Pinguizz es un pingüino amigo de Monezz.");
    await save("zz-mone-choco", "Monezz Choco", "Monezz Choco cura heridas.");
    const { imageId } = await h.adminKnowledgeImage(owner({ entryId: "zz-mone", data: PNG, caption: "Monezz con bufanda" })) as { imageId: string };

    const ping = await h.knowledgeInternals.retrieveKnowledge("¿Cómo es Pinguizz?");
    expect(ping.hits).toEqual(expect.arrayContaining(["zz-pingui", "zz-mone"])); // Monezz sale por la relación de texto…
    expect(ping.kbImages).toEqual([]); // …pero su foto no, porque no la han nombrado
    expect(ping.image).toBeUndefined();

    const mone = await h.knowledgeInternals.retrieveKnowledge("¿Cómo es Monezz?");
    expect(mone.kbImages).toEqual([{ id: imageId, url: `/api/knowledgeImage?id=${imageId}`, entryId: "zz-mone", name: "Monezz", caption: "Monezz con bufanda" }]);
    expect(mone.image).toBe(PNG); // el modelo con visión la ve, y sabe de quién es

    expect((await h.knowledgeInternals.retrieveKnowledge("¿Qué hace Monezz Choco?")).kbImages).toEqual([]);
    // Sin preguntar por el aspecto se le OFRECE a la IA para colocarla, pero no se le adjunta.
    const sin = await h.knowledgeInternals.retrieveKnowledge("¿Qué hace Monezz con sus amigos?");
    expect(sin.kbImages?.map(i => i.entryId)).toEqual(["zz-mone"]);
    expect(sin.image).toBeUndefined();

    const img = await h.knowledgeImage(imageId);
    expect(img?.type).toBe("image/png");
    expect(await h.knowledgeImage("../x")).toBeNull();
  });
});
