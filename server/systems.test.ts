// Grandes sistemas (v1.7): permisos, memoria, mapa de conocimiento, flujos, rutinas, búsqueda con fuentes y extensiones.
import { describe, expect, it } from "vitest";
import { DEFAULT_FEATURES, canUse, featureMessage, normalizeFeatures } from "./features.js";
import { applyMemoryTags, memoryAllowed, memoryContext, normalizeMemory, stripMemoryTags } from "./memory.js";
import { aiSteps, flowOrder, normalizeFlows, normalizeGraph, pickGraphNodes, stepInput } from "./graphflow.js";
import { afterRun, cleanTime, dueRoutines, firstRun, parseRoutineTag, stripRoutineTags } from "./routines.js";
import { parseGrounded, sourcesContext } from "./search.js";
import { BUILTIN_EXTENSIONS, callsMon, fillTemplate, inviteCode, normalizeExtensions, validCode } from "./ecosystem.js";

describe("permisos de las funciones", () => {
  it("lo que cuesta dinero viene apagado y lo demás encendido", () => {
    const f = normalizeFeatures(undefined);
    expect(f.rules.sources.on).toBe(false); expect(f.rules.pulse.on).toBe(false); expect(f.rules.openLab.on).toBe(false);
    expect(f.rules.memory.on).toBe(true); expect(f.rules.flow.on).toBe(true);
    expect(f.rules.openLab.plan).toBe("max");
  });
  it("respeta plan, apagado y solo administradores; el administrador siempre puede", () => {
    const f = normalizeFeatures({ rules: { flow: { on: true, plan: "pro" }, spaces: { on: false }, memory: { on: true, adminOnly: true } } });
    expect(canUse(f, "flow", "free", false)).toEqual({ ok: false, reason: "plan", plan: "pro" });
    expect(canUse(f, "flow", "coding", false).ok).toBe(true);
    expect(canUse(f, "spaces", "max", false)).toEqual({ ok: false, reason: "off" });
    expect(canUse(f, "memory", "max", false)).toEqual({ ok: false, reason: "admin" });
    expect(canUse(f, "spaces", "free", true).ok).toBe(true);
    expect(featureMessage("flow", { ok: false, reason: "plan", plan: "pro" })).toContain("Pro");
  });
  it("valida el modelo de búsqueda, migra los Gemini antiguos, el tope y los comandos globales", () => {
    const f = normalizeFeatures({ searchModel: "x y; drop", searchPerDay: 99999, commands: [{ name: "Plan del día", prompt: "Organiza mi día" }, { name: "", prompt: "x" }] });
    expect(f.searchModel).toBe(DEFAULT_FEATURES.searchModel); expect(f.searchPerDay).toBe(5000); expect(f.commands).toHaveLength(1);
    expect(DEFAULT_FEATURES.searchModel).toBe("gemini-3.8-flash");
    expect(normalizeFeatures({ searchModel: "gemini-2.5-flash" }).searchModel).toBe("gemini-3.8-flash");
    expect(normalizeFeatures({ searchModel: "gemini-2.0-flash" }).searchModel).toBe("gemini-3.8-flash");
  });
});

describe("Mon Memoria", () => {
  it("agrega, no repite y olvida con las marcas", () => {
    let st = normalizeMemory({ items: [{ id: "abcd1234", text: "Le gusta Python", by: "mon" }] });
    const a = applyMemoryTags(st, "Hola\n[[memoria: Se llama Capi]]\n[[memoria: le gusta python]]", 1);
    expect(a.changes.added.map(x => x.text)).toEqual(["Se llama Capi"]);
    st = a.state;
    const b = applyMemoryTags(st, "Listo [[olvidar-memoria: le gusta Python]]", 2);
    expect(b.changes.removed.map(x => x.text)).toEqual(["Le gusta Python"]);
    expect(b.state.items.map(i => i.text)).toEqual(["Se llama Capi"]);
  });
  it("no guarda datos privados y quita las marcas del texto", () => {
    expect(memoryAllowed("Su contraseña es 1234")).toBe(false);
    expect(memoryAllowed("Su tarjeta 4111111111111111")).toBe(false);
    expect(memoryAllowed("Toma medicamento para la presión")).toBe(false);
    expect(memoryAllowed("Programa juegos en HTML")).toBe(true);
    expect(stripMemoryTags("Hecho.\n\n[[memoria: x y z]]")).toBe("Hecho.");
  });
  it("si se apaga no manda nada al modelo", () => {
    expect(memoryContext({ enabled: false, items: [] })).toBe("");
    expect(memoryContext({ enabled: true, items: [{ id: "a1b2", text: "Usa Vercel", createdMs: 0, by: "mon" }] })).toContain("Usa Vercel");
  });
});

describe("Mon Knowledge Graph", () => {
  const g = normalizeGraph({ nodes: [
    { id: "n1", title: "Plushy Fights", text: "Juego de batallas por turnos", kind: "proyecto", tags: ["juego"] },
    { id: "n2", title: "Zorry", text: "Personaje zorro del clan", kind: "persona" },
    { id: "n3", title: "Receta de pan", text: "Harina y agua" },
    { id: "n3", title: "repetido" }, { id: "x", title: "" }
  ], edges: [{ id: "e1", a: "n1", b: "n2", label: "protagonista" }, { id: "e2", a: "n2", b: "n1" }, { id: "e3", a: "n1", b: "zz" }] });
  it("limpia notas y conexiones repetidas o rotas", () => {
    expect(g.nodes.map(n => n.id)).toEqual(["n1", "n2", "n3"]);
    expect(g.edges.map(e => e.id)).toEqual(["e1"]);
  });
  it("elige las notas relevantes y sus vecinas", () => {
    const picked = pickGraphNodes(g, "¿Cómo mejoro las batallas de Plushy Fights?");
    expect(picked.map(p => p.node.id)).toEqual(["n1", "n2"]);
    expect(picked[0].links[0]).toContain("Zorry");
    expect(pickGraphNodes(g, "hola")).toEqual([]);
  });
});

describe("Mon Flow", () => {
  const flows = normalizeFlows([{ id: "f1", name: "Resumen y traducción", nodes: [
    { id: "a", type: "entrada", x: 0, y: 0 }, { id: "b", type: "herramienta", tool: "resumir", x: 0, y: 100 },
    { id: "c", type: "herramienta", tool: "traducir", instruction: "al inglés", x: 0, y: 200 }, { id: "d", type: "salida", x: 0, y: 300 }
  ], edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "d" }, { from: "c", to: "c" }] }], ["Mon-5.5"]);
  it("ordena los pasos y cuenta los que usan IA", () => {
    expect(flowOrder(flows[0]).map(n => n.id)).toEqual(["a", "b", "c", "d"]);
    expect(aiSteps(flows[0])).toBe(2);
    expect(flows[0].nodes[1].model).toBe("Mon-5.5");
  });
  it("cada paso recibe lo que salió de los anteriores", () => {
    expect(stepInput(flows[0], flows[0].nodes[2], { b: "resumen" }, "texto")).toBe("resumen");
    expect(stepInput(flows[0], flows[0].nodes[0], {}, "texto")).toBe("texto");
  });
  it("avisa si hay un círculo", () => {
    const [f] = normalizeFlows([{ id: "f2", nodes: [{ id: "a", type: "modelo" }, { id: "b", type: "modelo" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "a" }] }], ["Mon-5.5"]);
    expect(() => flowOrder(f)).toThrow(/círculo/);
  });
});

describe("Mon Rutinas", () => {
  const tz = "America/Guatemala";
  const now = Date.UTC(2026, 11, 15, 12, 0); // 06:00 en Guatemala, lunes
  it("lee la marca y calcula la primera vez", () => {
    const r = parseRoutineTag("Resumen de mis pendientes | 07:30 | cada día", tz, now)!;
    expect(r.time).toBe("07:30"); expect(r.repeat).toBe("daily");
    expect(r.nextMs).toBe(Date.UTC(2026, 11, 15, 13, 30));
    expect(parseRoutineTag("sin hora", tz, now)).toBeNull();
    expect(stripRoutineTags("Listo\n[[rutina: x | 07:00]]")).toBe("Listo");
  });
  it("si la hora ya pasó empieza mañana; después de correr va a la siguiente", () => {
    const at = firstRun("05:00", "daily", tz, now);
    expect(at).toBe(Date.UTC(2026, 11, 16, 11, 0));
    const r = { id: "r1", text: "x", time: "05:00", repeat: "daily" as const, tz, enabled: true, nextMs: at, createdMs: 0 };
    expect(afterRun(r, at + 1000)).toBe(Date.UTC(2026, 11, 17, 11, 0));
    expect(dueRoutines([r], at + 1).map(x => x.id)).toEqual(["r1"]);
    expect(dueRoutines([{ ...r, enabled: false }], at + 1)).toEqual([]);
    expect(cleanTime("7:05")).toBe("07:05"); expect(cleanTime("25:00")).toBe("");
  });
});

describe("Mon Sources", () => {
  it("lee el texto y las fuentes sin repetir", () => {
    const r = parseGrounded({ candidates: [{ content: { parts: [{ text: "Dato " }, { text: "actual." }] }, groundingMetadata: { webSearchQueries: ["q"], groundingChunks: [
      { web: { uri: "https://a.com/1", title: "a.com" } }, { web: { uri: "https://a.com/1", title: "a.com" } }, { web: { uri: "http://inseguro.com", title: "x" } }, { web: { uri: "https://b.org/2", title: "B" } }] } }] });
    expect(r.text).toBe("Dato actual.");
    expect(r.sources.map(s => [s.n, s.url])).toEqual([[1, "https://a.com/1"], [2, "https://b.org/2"]]);
    expect(sourcesContext(r)).toContain("[2] B");
    expect(sourcesContext({ text: "", sources: [], queries: [] })).toBe("");
  });
});

describe("extensiones y espacios", () => {
  it("mezcla las de Mon IA con las del panel y descarta las incompletas", () => {
    const l = normalizeExtensions([{ id: "resumir", name: "Resumir corto", kind: "comando", command: "resumir", template: "Corto: {texto}" }, { id: "mala", name: "Mala", kind: "comando", command: "x", template: "sin hueco" }]);
    expect(l.find(e => e.id === "resumir")?.template).toBe("Corto: {texto}");
    expect(l.some(e => e.id === "mala")).toBe(false);
    expect(l.length).toBe(BUILTIN_EXTENSIONS.length);
    expect(fillTemplate("Resume: {texto}", "  hola ")).toBe("Resume: hola");
  });
  it("códigos de invitación y llamada a Mon", () => {
    const c = inviteCode(); expect(validCode(c)).toBe(true); expect(validCode("ABC")).toBe(false);
    expect(callsMon("@mon ayúdanos")).toBe(true); expect(callsMon("correo@monica.com")).toBe(false);
  });
});

import { parseGameMove } from "./monGames.js";
describe("Mon Games", () => {
  it("lee la jugada y descarta lo que no es válido", () => {
    const m = parseGameMove('Ok {"comentario":"¡Salto!","acciones":[{"tipo":"tecla","tecla":"Space","ms":5000},{"tipo":"tecla","tecla":"F12"},{"tipo":"toque","x":2,"y":0.5},{"tipo":"borrar"}]}');
    expect(m.comment).toBe("¡Salto!");
    expect(m.actions).toEqual([{ type: "key", key: " ", ms: 1500 }, { type: "click", x: 1, y: 0.5 }]);
    expect(parseGameMove("nada").actions).toEqual([]);
  });
});
