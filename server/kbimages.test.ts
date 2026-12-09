// Imágenes: que cada foto se asocie a SU ficha (antes, preguntando por Pingüi podía salir la foto de Mone).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { namedIn, pickLibraryImages, retrieveFrom, sanitizeEntry, searchTokensFor, DEFAULT_CATEGORIES, type KnowledgeEntry, type KnowledgeStore } from "./knowledge.js";
import { buildSystemPrompt } from "./games.js";

const canon = (JSON.parse(readFileSync(new URL("../docs/enciclopedia-clan-peluche-1.6.7-completa.json", import.meta.url), "utf8")).entries as unknown[])
  .map(e => sanitizeEntry(e, DEFAULT_CATEGORIES));
const ids = (text: string) => namedIn(text, canon).map(e => e.id);

describe("qué ficha se nombra en la pregunta", () => {
  it("Pingüi es Pingüi, no Mone", () => {
    expect(ids("¿Quién es Pingüi?")).toEqual(["pingui"]);
    expect(ids("como es pingui")).toEqual(["pingui"]);
  });
  it("un nombre largo gana al corto que contiene", () => {
    expect(ids("Háblame de Mone Chocolate")).toEqual(["mone-chocolate"]);
    expect(ids("¿Qué poderes tiene Ice Mone?")).toEqual(["ice-mone"]);
    expect(ids("¿Qué es el Clan Pingüi?")).toEqual(["clan-pingui"]);
  });
  it("varias fichas, en el orden en que se nombran", () => {
    expect(ids("¿Pingüi y Mone son amigos?")).toEqual(["pingui", "mone"]);
  });
  it("sin nombres, nada", () => { expect(ids("¿Qué juegos me recomiendas?")).toEqual([]); });
});

describe("retrieveFrom con la enciclopedia real: la pregunta sobre Pingüi trae a Pingüi", () => {
  it("Pingüi está entre las fichas y es la nombrada", async () => {
    const docs = canon.map(e => ({ ...e, searchTokens: searchTokensFor(e) }));
    const store: KnowledgeStore = {
      byTokens: async (t, n) => docs.filter(e => e.searchTokens.some(x => t.includes(x))).slice(0, n),
      byCategory: async (c, n) => docs.filter(e => e.category === c).slice(0, n),
      byIds: async list => docs.filter(e => list.includes(e.id))
    };
    const r = await retrieveFrom(store, "¿Cómo es Pingüi?");
    expect(namedIn("¿Cómo es Pingüi?", r.entries).map(e => e.id)).toEqual(["pingui"]);
  });
});

describe("biblioteca: solo las imágenes pertinentes, con quién aparece", () => {
  const lib = [
    { id: "a", name: "foto 1", url: "https://x/a.jpg", subject: "Mone", description: "Mone sonriendo con su bufanda" },
    { id: "b", name: "foto 2", url: "https://x/b.jpg", subject: "Pingüi", description: "Pingüi en su trono de hielo" },
    { id: "c", name: "IMG_2034", url: "https://x/c.jpg" },
    ...Array.from({ length: 97 }, (_, i) => ({ id: `z${i}`, name: `paisaje ${i}`, url: `https://x/z${i}.jpg`, subject: "Bosque", description: "árboles" }))
  ];
  it("pregunta por Pingüi → solo la de Pingüi", () => {
    expect(pickLibraryImages("¿Cómo es Pingüi?", lib, ["Pingüi"]).map(i => i.id)).toEqual(["b"]);
  });
  it("sin relación → ninguna (antes iban las 100 en cada mensaje)", () => {
    expect(pickLibraryImages("¿Qué juegos me recomiendas?", lib)).toEqual([]);
  });
  it("nunca más de 8", () => {
    expect(pickLibraryImages("muéstrame el bosque con árboles", lib).length).toBe(8);
  });
});

describe("prompt", () => {
  it("cada imagen de la enciclopedia va con el nombre de su ficha y la regla de colocación", () => {
    const p = buildSystemPrompt({ model: "Mon-5.5", todayIso: "2026-12-09", gamesContext: "", kbImageContext: "- Ficha «Pingüi»: ![Pingüi](/api/knowledgeImage?id=abc123)" });
    expect(p).toContain("Cada imagen pertenece SOLO a la ficha indicada");
    expect(p).toContain("![Pingüi](/api/knowledgeImage?id=abc123)");
    expect(buildSystemPrompt({ model: "Mon-5.5", todayIso: "2026-12-09", gamesContext: "" })).not.toContain("Imágenes de la enciclopedia");
  });
});

// Evita que alguien vuelva a coger las fotos de las «3 primeras fichas»: Mone tiene fotos y Pingüi no.
it("en el canon, Mone tiene fotos y Pingüi no (el caso que falló)", () => {
  const byId = Object.fromEntries(canon.map(e => [e.id, e])) as Record<string, KnowledgeEntry>;
  expect(byId.mone.imageIds.length).toBeGreaterThan(0);
  expect(byId.pingui.imageIds.length).toBe(0);
});

import { normalizeConfig } from "./settings.js";
it("el panel guarda «quién aparece» y la descripción de cada imagen", () => {
  const c = normalizeConfig({ imageLibrary: [{ id: "b", name: "foto 2", url: "https://x/b.jpg", subject: "Pingüi", description: "En su trono" }, { id: "c", name: "x", url: "http://inseguro/c.jpg" }] });
  expect(c.imageLibrary).toEqual([{ id: "b", name: "foto 2", url: "https://x/b.jpg", subject: "Pingüi", description: "En su trono" }]);
});
