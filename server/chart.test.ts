import { describe, expect, it } from "vitest";
import { parseChart, toCsv } from "../src/lib/chartSpec.js";

describe("gráficas del chat", () => {
  it("lee series y formas cortas", () => {
    const c = parseChart('{"type":"line","labels":["ene","feb"],"series":[{"name":"Ventas","data":[10,"20"]}]}');
    expect(c?.series[0].data).toEqual([10, 20]);
    expect(parseChart('{"type":"ranking","items":[{"name":"Ana","value":9},{"name":"Luis","value":7}]}')?.labels).toEqual(["Ana", "Luis"]);
    expect(parseChart("no es json")).toBeNull();
    expect(parseChart('{"type":"bar","series":[]}')).toBeNull();
  });
  it("arma CSV", () => { expect(toCsv([["a", "b,c"], ["1", 'di "x"']])).toBe('a,"b,c"\n1,"di ""x"""'); });
});
