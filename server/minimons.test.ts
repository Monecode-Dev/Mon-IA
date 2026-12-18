// Mínimons: equipo por defecto, limpieza de datos, elección de conejito, marcas y reparto de encargos.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEAM, JOBS_MAX, briefContext, cleanMember, guessSkill, jobSystem, jobUser, makeRoom, minimonsPrompt, normalizeMinimons,
  openCount, parseJobAnswer, parseMinimonTags, parseSplitPlan, pickMinimon, stripMinimonTags, workingCount, STALE_MS, type MinimonJob
} from "./minimons.js";

const job = (id: string, status: MinimonJob["status"], extra: Partial<MinimonJob> = {}): MinimonJob => ({ id, minimonId: "copito", text: `encargo ${id}`, status, from: "board", createdMs: 1, ...extra });

describe("equipo de Mínimons", () => {
  it("sin datos trae los 4 conejitos por defecto", () => {
    const st = normalizeMinimons(undefined);
    expect(st.team.map(m => m.name)).toEqual(["Copito", "Canela", "Trébol", "Chispa"]);
    expect(st.jobs).toEqual([]);
    expect(new Set(DEFAULT_TEAM.map(m => m.skill)).size).toBe(4);
  });
  it("limpia nombres, colores, accesorios y especialidades inválidas", () => {
    const m = cleanMember({ id: "zz9", name: "  Bolita [[x]]  con un nombre larguísimo de verdad", skill: "hackear", fur: "red", accessory: "corona", note: "Habla\ncomo pirata", done: -4 });
    expect(m.name.length).toBeLessThanOrEqual(20); expect(m.name).not.toContain("[[");
    expect(m.skill).toBe("organizar"); expect(m.fur).toMatch(/^#[0-9a-f]{6}$/); expect(m.accessory).toBe("lazo");
    expect(m.note).toBe("Habla como pirata"); expect(m.done).toBe(0); expect(m.id).toBe("zz9");
  });
  it("quita ids repetidos y encargos sin texto o con estado raro", () => {
    const st = normalizeMinimons({ team: [{ id: "abc", name: "A" }, { id: "abc", name: "B" }], jobs: [{ id: "j1aa", text: "", status: "ready" }, { id: "j2bb", text: "hola", status: "rarito", minimonId: "abc" }] });
    expect(st.team).toHaveLength(1);
    expect(st.jobs).toHaveLength(1); expect(st.jobs[0].status).toBe("failed");
  });
});

describe("elegir Mínimon", () => {
  it("adivina la especialidad por el encargo", () => {
    expect(guessSkill("Escribe un correo para mi profe")).toBe("escribir");
    expect(guessSkill("Dame ideas de nombres para mi juego")).toBe("ideas");
    expect(guessSkill("Explícame la fotosíntesis para mi examen")).toBe("explicar");
    expect(guessSkill("Arregla este código de JavaScript")).toBe("codigo");
    expect(guessSkill("Revisa la ortografía de esto")).toBe("revisar");
    expect(guessSkill("Planea mi semana")).toBe("organizar");
  });
  it("respeta el nombre pedido (sin importar tildes) y si no, el menos ocupado de esa especialidad", () => {
    const st = normalizeMinimons(undefined);
    expect(pickMinimon(st, "lo que sea", "trebol").name).toBe("Trébol");
    expect(pickMinimon(st, "Escribe un mensaje", "auto").name).toBe("Canela");
    st.team.push({ ...st.team[1], id: "miel", name: "Miel" });
    st.jobs.push(job("a1", "working", { minimonId: "canela" }));
    expect(pickMinimon(st, "Escribe un mensaje").name).toBe("Miel");
  });
});

describe("encargos", () => {
  it("lee el resultado y su resumen, y separa la pregunta cuando no pudo avanzar", () => {
    const r = parseJobAnswer("Aquí está tu plan.\n1. Hacer algo\n[[resumen: Plan de la semana en 5 pasos]]");
    expect(r.result).toBe("Aquí está tu plan.\n1. Hacer algo"); expect(r.summary).toBe("Plan de la semana en 5 pasos"); expect(r.question).toBeUndefined();
    const q = parseJobAnswer("[[pregunta: ¿Para qué día es la fiesta?]]");
    expect(q.question).toBe("¿Para qué día es la fiesta?"); expect(q.result).toBe("");
  });
  it("arma el mensaje de seguimiento con la respuesta de la persona", () => {
    expect(jobUser({ text: "Invitación", question: "¿Qué día?", answer: "El sábado" })).toContain("El sábado");
    expect(jobUser({ text: "Invitación", result: "Hola…", answer: "Más corto" })).toContain("Más corto");
  });
  it("las instrucciones no nombran proveedores y llevan la nota de la persona", () => {
    const s = jobSystem({ ...DEFAULT_TEAM[1], note: "Usa un tono formal" }, briefContext(null, "hoy"));
    expect(s).toContain("Canela"); expect(s).toContain("Usa un tono formal"); expect(s).not.toMatch(/gemini|openai|mistral|groq/i);
  });
  it("hace espacio borrando primero lo terminado y nunca lo abierto", () => {
    const st = normalizeMinimons(undefined);
    st.jobs = Array.from({ length: JOBS_MAX }, (_, i) => job(`j${i}x`, i < 5 ? "done" : "queued", { finishedMs: i }));
    expect(makeRoom(st, 2)).toBe(true);
    expect(st.jobs).toHaveLength(JOBS_MAX - 2); expect(st.jobs.some(j => j.id === "j0x")).toBe(false);
    st.jobs = Array.from({ length: JOBS_MAX }, (_, i) => job(`q${i}x`, "queued"));
    expect(makeRoom(st, 1)).toBe(false);
  });
  it("cuenta lo abierto y lo que trabaja, sin contar lo que se quedó colgado", () => {
    const st = normalizeMinimons(undefined);
    st.jobs = [job("a1aa", "working", { startedMs: 1000 }), job("b1bb", "working", { startedMs: 1000 + STALE_MS }), job("c1cc", "queued")];
    expect(openCount(st)).toBe(3);
    expect(workingCount(st, 1000 + STALE_MS + 10)).toBe(1);
  });
});

describe("Mon Duet delega y reparte", () => {
  it("lee las marcas [[minimon: …]] (con o sin nombre) y las quita del texto", () => {
    const t = "Se lo paso a Canela.\n[[minimon: Canela | Escribe el correo para pedir permiso]]\n[[minimon: Haz un plan de estudio de 3 días]]";
    expect(parseMinimonTags(t)).toEqual([{ who: "Canela", text: "Escribe el correo para pedir permiso" }, { who: "auto", text: "Haz un plan de estudio de 3 días" }]);
    expect(stripMinimonTags(t)).toBe("Se lo paso a Canela.");
  });
  it("reparte entre 2 y 3 partes y descarta planes que no sirven", () => {
    const team = normalizeMinimons(undefined).team;
    const plan = parseSplitPlan('Claro: [{"minimon":"Canela","encargo":"Escribe la invitación"},{"minimon":"Chispa","encargo":"Ideas de juegos para la fiesta"},{"minimon":"Copito","encargo":"Lista de compras"},{"minimon":"Trébol","encargo":"otra más"}]', team);
    expect(plan.map(p => p.minimonId)).toEqual(["canela", "chispa", "copito"]);
    expect(parseSplitPlan("no sé", team)).toEqual([]);
    expect(parseSplitPlan('[{"minimon":"Canela","encargo":"Solo una parte aquí"}]', team)).toEqual([]);
  });
  it("las instrucciones para Mon Duet nombran al equipo", () => {
    const p = minimonsPrompt(DEFAULT_TEAM);
    expect(p).toContain("[[minimon:"); expect(p).toContain("Copito"); expect(p).toContain("Chispa");
  });
});
