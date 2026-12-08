import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES, buildCanonIndex, buildKnowledgeContext, changedFields, normalize, parseLearnCommand, queryTokens, rankEntries, retrieveFrom, sanitizeEntry, searchTokensFor, slugify, stem, type KnowledgeEntry, type KnowledgeStore } from "./knowledge.js";
import { CANON_SEED as SEED_RAW, LEGACY_HASHES } from "./canon-seed.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const seed = SEED_RAW.map(e => sanitizeEntry(e));
describe("canon inicial", () => {
  it("todas las entradas son válidas, únicas y con relaciones a entradas que existen", () => {
    const ids = new Set(seed.map(e => e.id));
    expect(ids.size).toBe(seed.length);
    for (const e of seed) for (const r of e.relations) expect(ids.has(r.targetId), `${e.id} → ${r.targetId}`).toBe(true);
  });
  it("los ocho maestros están conectados con sus fichas (para que la IA las reciba)", () => {
    const m = seed.find(e => e.id === "los-ocho-maestros")!;
    expect(m.relations.map(r => r.targetId)).toEqual(["mone", "zorry", "leopardito", "mone-telarana", "mone-chocolate", "don-ardilla", "cremita", "ice-mone"]);
  });
  it("la escala de 15 rangos está completa y ninguna etiqueta se recorta", () => {
    for (const id of ["rango-calamidad", "rango-dios", "rango-galaxia", "rango-demonio", "rango-supremo", "rango-especial", "rango-grado-1", "rango-semi-grado-1", "rango-grado-2", "rango-semi-grado-2", "rango-grado-3", "grado-4", "rango-grado-5", "rango-grado-6", "rango-grado-7", "rango-trabajador"])
      expect(seed.some(e => e.id === id), id).toBe(true);
    for (const raw of SEED_RAW) expect(sanitizeEntry(raw).tags.length, raw.id).toBe(raw.tags.length);
  });
  it("las huellas antiguas nunca coinciden con el texto nuevo (la migración no se repite sola)", () => {
    const h = (d: string) => createHash("sha256").update(d).digest("hex").slice(0, 24);
    for (const [id, hashes] of Object.entries(LEGACY_HASHES)) { const e = seed.find(x => x.id === id)!; expect(e, id).toBeTruthy(); expect(hashes).not.toContain(h(e.description)); }
  });
  it("el seed coincide con docs/enciclopedia-clan-peluche-1.6.7-completa.json", () => {
    const file = JSON.parse(readFileSync(new URL("../docs/enciclopedia-clan-peluche-1.6.7-completa.json", import.meta.url), "utf8")).entries as { id: string; description: string }[];
    expect(file.length).toBe(seed.length);
    for (const f of file) expect(seed.find(e => e.id === f.id)?.description, f.id).toBe(f.description);
  });
  it("no inventa a Sora y conserva la lista confirmada de los ocho maestros", () => {
    expect(seed.some(e => e.id === "sora")).toBe(false);
    const masters = seed.find(e => e.id === "los-ocho-maestros")!;
    expect(masters.status).toBe("canon");
    expect(masters.description).toContain("Ice Mone");
    expect(masters.description).toContain("Mone Telaraña");
  });
  it("Mone conserva sus cuatro poderes separados", () => {
    const m = seed.find(e => e.id === "mone")!;
    expect(m.relations.filter(r => r.type === "tiene el poder").map(r => r.targetId)).toEqual(["antigravedad", "masa", "control-del-espacio", "el-infinito"]);
  });
  it("Pusheen es la escritura oficial y Puschenk solo un alias", () => {
    const f = seed.find(e => e.id === "familia-pusheen")!; expect(f.name).toBe("Familia Pusheen"); expect(f.aliases).toContain("Puschenk");
  });
});

describe("búsqueda", () => {
  it("normaliza y crea identificadores", () => {
    expect(normalize("¡Vacío  Infinito!")).toBe("vacio infinito"); expect(slugify("Calamidad Alto #2")).toBe("calamidad-alto-2");
  });
  it("tokens de la pregunta incluyen nombres compuestos", () => {
    const t = queryTokens("¿Qué poderes tiene el Rey de los Monstruos?");
    expect(t).toContain("monstruos"); expect(t).toContain("poderes"); expect(t.length).toBeLessThanOrEqual(30);
  });
  it("amplía preguntas generales sobre rangos, dominios y Black Flash", () => {
    const ranks = queryTokens("¿Cuáles son todos los rangos?");
    expect(ranks).toContain("rangos kunan"); expect(ranks).toContain("rango"); expect(ranks).toContain("calamidad");
    const domains = queryTokens("Explícame los dominios");
    expect(domains).toContain("choque de dominios"); expect(domains).toContain("dominio simple");
    const flash = queryTokens("¿Qué es Black Flash?");
    expect(flash).toContain("black flash"); expect(flash).toContain("kunan");
  });
  it("las palabras de la persona nunca se pierden por el límite de 30", () => {
    const t = queryTokens("¿Qué rango tiene Leopardito y cuáles son todos los rangos, dominios y monstruos del Kunan?");
    expect(t.length).toBeLessThanOrEqual(30); expect(t).toContain("leopardito");
  });
  it("singular aproximado", () => {
    expect(stem("dominios")).toBe("dominio"); expect(stem("maldiciones")).toBe("maldicion"); expect(stem("rangos")).toBe("rango"); expect(stem("kunan")).toBe("kunan");
  });
  it("la entrada correcta sale primero y el alias funciona", () => {
    expect(rankEntries("háblame de zorry", seed)[0].id).toBe("zorry");
    expect(rankEntries("quién es el rey de los monstruos", seed)[0].id).toBe("rey-de-los-monstruos");
    expect(rankEntries("y los puschenk?", seed)[0].id).toBe("familia-pusheen");
    expect(rankEntries("receta de pizza", seed)).toEqual([]);
  });
  it("los tokens de búsqueda de una entrada cubren nombre, alias y etiquetas", () => {
    const t = searchTokensFor({ name: "Vacío Infinito", aliases: ["Vacio Infinito"], tags: ["expansion de dominio"] });
    expect(t).toEqual(expect.arrayContaining(["vacio infinito", "vacio", "infinito", "expansion de dominio"]));
  });
  it("el contexto marca el estado y nunca incluye archivados", () => {
    const pending = sanitizeEntry({ id: "dato-pendiente", name: "Dato pendiente", category: "Otros", status: "pendiente", description: "" });
    const ctx = buildKnowledgeContext([...seed.filter(e => e.id === "mone"), pending, { ...seed[0], id: "x", name: "Viejo", status: "archivado" }], { "clan-peluche": "Clan Peluche" });
    expect(ctx).toMatch(/\[CANON\] Mone/); expect(ctx).toMatch(/\[PENDIENTE\] Dato pendiente .*Pendiente de información del propietario/); expect(ctx).not.toMatch(/Viejo/);
    expect(ctx).toMatch(/líder de → Clan Peluche/);
  });
});

describe("//learn//", () => {
  it("detecta las dos formas del comando", () => {
    expect(parseLearnCommand("//learn//\nZorry tiene algo nuevo")).toBe("Zorry tiene algo nuevo");
    expect(parseLearnCommand("///Learn-New/// dato")).toBe("dato");
    expect(parseLearnCommand("hola //learn// no")).toBeNull();
  });
  it("sanitizeEntry valida categoría y nombre", () => {
    expect(() => sanitizeEntry({ name: "X", category: "Inventada" })).toThrow(/Categoría/);
    expect(() => sanitizeEntry({ category: DEFAULT_CATEGORIES[0] })).toThrow(/nombre/);
    expect(sanitizeEntry({ name: "Nuevo", category: "Otros", status: "raro" }).status).toBe("pendiente");
  });
  it("changedFields detecta lo que cambió", () => {
    const z = seed.find(e => e.id === "zorry")!;
    expect(changedFields(z, { ...z, description: "otra" })).toEqual(["description"]); expect(changedFields(null, z)).toEqual(["nueva entrada"]);
  });
});

// Recuperación con la enciclopedia REAL y una base de datos en memoria que, como Firestore, devuelve por orden de id.
describe("recuperación del canon completo", () => {
  const docs = seed.map(e => ({ ...e, searchTokens: searchTokensFor(e) })).sort((a, b) => a.id.localeCompare(b.id));
  const store: KnowledgeStore = {
    byTokens: async (t, n) => docs.filter(e => e.searchTokens.some(x => t.includes(x))).slice(0, n),
    byCategory: async (c, n) => docs.filter(e => e.category === c).slice(0, n),
    byIds: async ids => docs.filter(e => ids.includes(e.id))
  };
  const ids = async (q: string) => (await retrieveFrom(store, q)).entries.map((e: KnowledgeEntry) => e.id);
  it("«Explícame todos los rangos» trae la escala completa, subniveles, estadísticas y Trabajador", async () => {
    const r = await retrieveFrom(store, "Explícame todos los rangos");
    const got = r.entries.map(e => e.id);
    expect(got).toEqual(expect.arrayContaining(["rangos-kunan", "subniveles-rangos", "estadisticas-evaluacion-kunan", "rango-trabajador", "rango-calamidad", "rango-dios", "rango-galaxia", "rango-demonio", "rango-supremo", "rango-especial", "rango-grado-1", "rango-semi-grado-1", "rango-grado-2", "rango-semi-grado-2", "rango-grado-3", "grado-4", "rango-grado-5", "rango-grado-6", "rango-grado-7"]));
    for (const name of ["Calamidad", "Grado 7", "Trabajador"]) expect(r.context).toContain(name);
    expect(r.context.length).toBeLessThanOrEqual(13_000);
  });
  it("Black Flash, dominios, TKI, técnicas V, maldiciones, monstruos, torneos, transferencias y cosmología", async () => {
    expect(await ids("¿Cómo funciona Black Flash?")).toEqual(expect.arrayContaining(["black-flash", "kunan"]));
    expect(await ids("Háblame de los dominios")).toEqual(expect.arrayContaining(["expansion-de-dominio", "tipos-de-dominio", "choque-de-dominios", "dominio-simple", "velos", "reglas-dominios-no-universales"]));
    expect(await ids("¿Qué es TKI?")).toEqual(expect.arrayContaining(["tki", "tecnicas-v", "maldiciones"]));
    expect(await ids("¿Qué son las técnicas V?")).toEqual(expect.arrayContaining(["tecnicas-v", "tki", "dominio-simple", "velos"]));
    expect(await ids("maldiciones")).toEqual(expect.arrayContaining(["maldiciones", "bosque-de-maldiciones"]));
    expect(await ids("Cuéntame de los monstruos")).toEqual(expect.arrayContaining(["monstruos", "rey-de-los-monstruos"]));
    expect(await ids("reglas de los torneos")).toEqual(expect.arrayContaining(["reglas-torneos", "combate-reglas-generales", "regla-no-escapar-combate"]));
    expect(await ids("transferencia de poderes")).toEqual(expect.arrayContaining(["transferencia-de-poderes"]));
    expect(await ids("¿Cómo es la cosmología?")).toEqual(expect.arrayContaining(["cosmologia", "multiverso-jujit", "universo-1a", "puente-de-universos", "clasificacion-riesgo-universos", "cosmoversos-rama"]));
  });
  it("los ocho maestros llegan con las ocho fichas", async () => {
    expect(await ids("¿Quiénes son los ocho maestros?")).toEqual(expect.arrayContaining(["los-ocho-maestros", "mone", "zorry", "leopardito", "mone-telarana", "mone-chocolate", "don-ardilla", "cremita", "ice-mone"]));
  });
  it("preguntas sobre un personaje traen su ficha primero y una charla normal no trae nada", async () => {
    expect((await ids("¿Quién es Zorry?"))[0]).toBe("zorry");
    expect(await ids("hola, ¿cómo estás?")).toEqual([]);
  });
  it("índice compacto por categoría", () => {
    const idx = buildCanonIndex(seed);
    expect(idx.length).toBeLessThanOrEqual(4000); expect(idx).not.toContain("(y más entradas)"); expect(idx).toMatch(/Rangos y jerarquías: .*Calamidad.*Rango Trabajador/);
  });
  it("el contexto resume en vez de cortar cuando no cabe todo", () => {
    const many = seed.slice(0, 40);
    const ctx = buildKnowledgeContext(many, {}, 6000);
    expect(ctx.length).toBeLessThanOrEqual(6000);
    expect(ctx.split("\n- [").length).toBeGreaterThan(15);
  });
});
