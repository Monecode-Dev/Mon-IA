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
