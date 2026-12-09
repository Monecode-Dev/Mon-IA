// Capítulos y otras fichas largas en categorías personalizadas: almacenamiento, fragmentación y recuperación.
// Reproduce el fallo «Mon IA solo conoce el título del capítulo» y comprueba que el contenido llega a la IA.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CATEGORIES, MAX_DESCRIPTION, RETRIEVAL_LIMITS, buildChunks, retrieveFrom, sanitizeEntry, searchTokensFor, splitDescription,
  type KnowledgeEntry, type KnowledgeStore
} from "./knowledge.js";

const CATS = [...DEFAULT_CATEGORIES, "Series y capítulos"];

/** Capítulo de prueba con principio, medio y final, personajes y diálogos. */
const CAP1 = `Al principio del capítulo, Zorry y Mone despiertan en la cabaña de Villa Musgo porque un temblor rompe las ventanas. Descubren que en el Bosque Lunar se ha abierto una grieta violeta que absorbe la luz.

En el camino aparece Abuela Trébol, que le entrega a Mone un amuleto de cuarzo y le advierte: «El cuarzo solo brilla cuando alguien miente». Mone lo guarda en su bufanda sin entender la advertencia.

A mitad del capítulo llegan al Puente de las Raíces. Antes de cruzarlo, Zorry le dice a Mone: «Si el puente se rompe, salta hacia la luz y no mires atrás». En medio del puente aparece Capitán Grisel, que asegura ser un guardián del bosque, pero el amuleto de cuarzo empieza a brillar y descubren que miente.

Capitán Grisel huye y deja caer un mapa con la ruta hacia el Corazón de la Grieta. Zorry decide seguir el mapa aunque Mone tiene miedo.

Al final del capítulo, Mone usa el amuleto para cerrar la grieta: lo lanza al centro y el cuarzo se vuelve negro. La grieta se cierra, pero en el último plano se ve a Capitán Grisel recogiendo un fragmento violeta, dejando claro que volverá.`;

const CAP2 = `Tres días después de cerrar la grieta, Mone descubre que el amuleto de cuarzo negro susurra por las noches. Zorry lo lleva a la Biblioteca Hueca, donde la bibliotecaria Lirio explica que el cuarzo guardó la voz de la grieta. El capítulo termina con Lirio escondiendo el amuleto en una caja de plata.`;

/** Capítulo largo (~45.000 caracteres) con datos únicos enterrados al principio, en medio y al final. */
function longChapter(): string {
  const filler = (i: number) => `Durante la jornada ${i}, los aldeanos de Villa Musgo recogieron setas número ${i * 7}, repararon la cerca ${i % 13} y anotaron en el registro que el viento soplaba del sur con fuerza ${i % 5}.`;
  const paras: string[] = ["Al comenzar la temporada de lluvias, el herrero Bastián forja una campana de cobre para avisar de las inundaciones."];
  for (let i = 1; i <= 230; i++) {
    paras.push(filler(i));
    if (i === 115) paras.push("En ese momento la cartógrafa Nerea descubre que la llave de obsidiana estaba escondida bajo el reloj de la torre norte, y se la entrega en secreto a Zorry.");
  }
  paras.push("Para terminar, Zorry abre con la llave de obsidiana la puerta del sótano y encuentra un huevo de dragón de musgo que empieza a moverse.");
  return paras.join("\n\n");
}

function entry(id: string, name: string, description: string, extra: Partial<KnowledgeEntry> = {}): KnowledgeEntry {
  return sanitizeEntry({ id, name, description, category: "Series y capítulos", status: "canon", ...extra }, CATS);
}

/** Almacén en memoria con el mismo comportamiento que Firestore (array-contains-any, igualdad por categoría, fragmentos). */
function memoryStore(entries: KnowledgeEntry[]): KnowledgeStore & { chunkCount: number } {
  const docs = entries.map(e => ({ ...e, searchTokens: searchTokensFor(e) }));
  const chunks = entries.flatMap(e => buildChunks(e));
  return {
    chunkCount: chunks.length,
    byTokens: async (t, n) => docs.filter(e => e.searchTokens.some(x => t.includes(x))).slice(0, n),
    byCategory: async (c, n) => docs.filter(e => e.category === c).slice(0, n),
    byIds: async ids => docs.filter(e => ids.includes(e.id)),
    chunksByTokens: async (t, n) => chunks.filter(c => c.tokens.some(x => t.slice(0, 30).includes(x))).slice(0, n),
    categories: async () => CATS
  };
}

const otherCanon = [
  sanitizeEntry({ id: "zorry", name: "Zorry", category: "Personajes", status: "canon", description: "Zorry es un zorro de peluche, compañero de Mone." }, CATS),
  sanitizeEntry({ id: "mone", name: "Mone", category: "Personajes", status: "canon", description: "Mone es la fundadora del Clan Peluche." }, CATS)
];
const cap1 = entry("cap-1-la-grieta", "Capítulo 1: La Grieta del Bosque Lunar", CAP1);
const cap2 = entry("cap-2-la-voz-del-cuarzo", "Capítulo 2: La Voz del Cuarzo", CAP2);
const capLargo = entry("cap-3-la-temporada-de-lluvias", "Capítulo 3: La Temporada de Lluvias", longChapter());
const store = memoryStore([...otherCanon, cap1, cap2, capLargo]);
const ask = (q: string) => retrieveFrom(store, q);

describe("almacenamiento de fichas largas", () => {
  it("la descripción se conserva completa (ya no se corta en 8.000 caracteres)", () => {
    expect(capLargo.description.length).toBeGreaterThan(40_000);
    expect(capLargo.description).toBe(longChapter().trim());
    expect(sanitizeEntry({ name: "x", category: "Series y capítulos", description: "a".repeat(MAX_DESCRIPTION + 50) }, CATS).description).toHaveLength(MAX_DESCRIPTION);
  });
  it("la categoría personalizada se acepta y una desconocida se rechaza", () => {
    expect(cap1.category).toBe("Series y capítulos");
    expect(() => sanitizeEntry({ name: "x", category: "Inventada" }, CATS)).toThrow(/Categoría desconocida/);
  });
  it("los fragmentos cubren TODO el texto, en orden y con solape", () => {
    const parts = splitDescription(capLargo.description);
    expect(parts.length).toBeGreaterThan(25);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(1400 + 260);
    for (const para of capLargo.description.split("\n\n")) expect(parts.some(p => p.includes(para))).toBe(true);
    expect(parts[1].startsWith("…")).toBe(true); // arrastra el final del anterior
    expect(splitDescription(CAP2)).toEqual([CAP2]); // lo corto queda en un solo fragmento
  });
  it("cada fragmento lleva el nombre y la categoría de su ficha (no pierde el contexto)", () => {
    const ch = buildChunks(capLargo);
    expect(ch.every(c => c.entryId === capLargo.id && c.entryName === capLargo.name && c.category === "Series y capítulos" && c.total === ch.length)).toBe(true);
    expect(ch.every(c => c.tokens.includes("temporada") && c.tokens.length <= 400)).toBe(true);
    expect(ch.map(c => c.id)).toEqual(ch.map((_, i) => `${capLargo.id}__${i}`));
  });
  it("antes del arreglo, el contenido no se podía buscar: el índice de la ficha solo tiene nombre/alias/etiquetas", () => {
    expect(searchTokensFor(cap1)).not.toContain("amuleto");
    expect(buildChunks(cap1).some(c => c.tokens.includes("amuleto"))).toBe(true);
  });
});

describe("Mon IA responde sobre el contenido del capítulo", () => {
  it("principio (con el título)", async () => {
    const r = await ask("¿Qué pasa al principio del capítulo de la Grieta del Bosque Lunar?");
    expect(r.ranked[0].id).toBe(cap1.id);
    expect(r.context).toContain("un temblor rompe las ventanas");
  });
  it("medio, sin decir el título: ¿quién le dio el amuleto a Mone?", async () => {
    const r = await ask("¿Quién le dio el amuleto de cuarzo a Mone?");
    expect(r.entries.map(e => e.id)).toContain(cap1.id);
    expect(r.context).toContain("Abuela Trébol");
  });
  it("diálogo literal, sin título", async () => {
    const r = await ask("¿Qué le dijo Zorry a Mone antes de cruzar el Puente de las Raíces?");
    expect(r.ranked[0].id).toBe(cap1.id);
    expect(r.context).toContain("«Si el puente se rompe, salta hacia la luz y no mires atrás»");
  });
  it("personaje secundario y detalle concreto", async () => {
    const r = await ask("¿Qué hace el Capitán Grisel y por qué descubren que miente?");
    expect(r.context).toContain("el amuleto de cuarzo empieza a brillar y descubren que miente");
  });
  it("final", async () => {
    const r = await ask("¿Cómo termina la Grieta del Bosque Lunar?");
    expect(r.context).toContain("recogiendo un fragmento violeta");
  });
  it("relaciona acontecimientos de distintos capítulos", async () => {
    const r = await ask("¿Qué le pasa al amuleto de cuarzo en los distintos capítulos?");
    const ids = r.ranked.map(e => e.id);
    expect(ids).toEqual(expect.arrayContaining([cap1.id, cap2.id]));
    expect(r.context).toContain("el cuarzo se vuelve negro");
    expect(r.context).toContain("susurra por las noches");
  });
  it("la categoría personalizada entra cuando se pregunta por ella", async () => {
    const r = await ask("¿Qué capítulos hay de la serie?");
    expect(r.broad).toBe(true);
    expect(r.ranked.map(e => e.id)).toEqual(expect.arrayContaining([cap1.id, cap2.id, capLargo.id]));
  });
});

describe("capítulo largo (fragmentación y recuperación de fragmentos)", () => {
  it("encuentra un dato enterrado en la mitad del capítulo sin decir el título", async () => {
    const r = await ask("¿Dónde estaba escondida la llave de obsidiana?");
    expect(r.ranked[0].id).toBe(capLargo.id);
    expect(r.context).toContain("bajo el reloj de la torre norte");
    expect(r.context).toMatch(/\[fragmento \d+\/\d+\]/);
    expect(r.context.length).toBeLessThanOrEqual(RETRIEVAL_LIMITS.normalChars);
  });
  it("principio y final del capítulo largo", async () => {
    expect((await ask("¿Qué forja el herrero Bastián al comenzar la temporada de lluvias?")).context).toContain("campana de cobre");
    const fin = await ask("¿Cómo termina el capítulo de la Temporada de Lluvias?");
    expect(fin.context).toContain("huevo de dragón de musgo");
  });
  it("si se pide el capítulo entero, llega en orden desde el principio y avisa de lo que falta", async () => {
    const r = await ask("Resume el Capítulo 3: La Temporada de Lluvias");
    expect(r.context).toContain("[fragmento 1/");
    expect(r.context).toMatch(/Faltan \d+ de \d+ fragmentos/);
    expect(r.context.indexOf("campana de cobre")).toBeGreaterThan(-1); // empieza por el principio
    expect(r.context.length).toBeLessThanOrEqual(r.broad ? RETRIEVAL_LIMITS.broadChars : RETRIEVAL_LIMITS.normalChars);
  });
  it("una ficha corta sigue llegando entera, sin marcas de fragmento", async () => {
    const r = await ask("¿Quién es Lirio en La Voz del Cuarzo?");
    expect(r.context).toContain(CAP2);
    expect(r.context).not.toContain("[fragmento");
  });
  it("las preguntas de siempre no cambian (personajes y temas sin capítulos)", async () => {
    const r = await ask("¿Quién es Zorry?");
    expect(r.ranked[0].id).toBe("zorry");
  });
});
