import { describe, expect, it } from "vitest";
import { JUDGE_COST, parseScores, shuffleOrder } from "./judge.js";

describe("/judge", () => {
  it("usa 6 llamadas y lee las notas anónimas", () => {
    expect(JUDGE_COST).toBe(6);
    const o = shuffleOrder(5, 12345);
    expect([...o].sort()).toEqual([0, 1, 2, 3, 4]);
    const s = parseScores("## Calificaciones\n- A: 7/10 — bien\n- **B**: 9/10 — x\n- C: 3 / 10 — y\n- D: 10/10\n- E: 5/10", o);
    expect([s[o[0]], s[o[1]], s[o[2]], s[o[3]], s[o[4]]]).toEqual([7, 9, 3, 10, 5]);
  });
});

import { MON_IA_FACTS, isAboutMonIA, roleSystem as roleSys, JUDGE_ROLES as ROLES } from "./judge.js";
describe("consejeros con los pies en la tierra", () => {
  it("si la pregunta es sobre Mon IA, opinan con lo que Mon IA es de verdad", () => {
    expect(isAboutMonIA("Califícate a ti mismo, Mon IA")).toBe(true);
    expect(isAboutMonIA("¿Abro una panadería en Xela?")).toBe(false);
    expect(roleSys(ROLES[3], "¿Qué opinas de Mon IA?")).toContain(MON_IA_FACTS);
    expect(roleSys(ROLES[3], "¿Abro una panadería?")).not.toContain("Mon Code");
  });
  it("todos deben proponer y no quedarse en pedir aclaraciones", () => {
    for (const r of ROLES) expect(roleSys(r)).toMatch(/Propuesta:.*/);
    expect(roleSys(ROLES[0])).toContain("no pidas más información");
  });
});
