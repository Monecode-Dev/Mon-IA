import { describe, expect, it } from "vitest";
import { LocalCounter, LocalPauses, routeKey, isTooLarge } from "./routeMemory.js";

describe("LocalPauses", () => {
  it("salta una ruta pausada y la libera al vencer", () => {
    const p = new LocalPauses();
    p.pause(routeKey("gemini", "gemini-3.5-flash"), 2_000, true);
    expect(p.get("gemini/gemini-3.5-flash", 1_000)).toEqual({ untilMs: 2_000, busy: true });
    expect(p.get("gemini/gemini-3.5-flash", 2_000)).toBeNull();
    expect(p.size).toBe(0);
  });
  it("no acorta una pausa más larga", () => {
    const p = new LocalPauses();
    p.pause("a", 5_000, false); p.pause("a", 3_000, true);
    expect(p.get("a", 0)).toEqual({ untilMs: 5_000, busy: false });
  });
  it("ignora pausas sin tiempo y se limpia", () => {
    const p = new LocalPauses();
    p.pause("a", 0, true); expect(p.get("a", 0)).toBeNull();
    p.pause("b", 10, true); p.clear("b"); expect(p.get("b", 0)).toBeNull();
  });
  it("no crece sin límite", () => {
    const p = new LocalPauses(3);
    const far = Date.now() + 60_000;
    for (let i = 0; i < 10; i++) p.pause(`r${i}`, far + i, true);
    expect(p.size).toBe(3);
    expect(p.get("r9", Date.now())).not.toBeNull();
  });
  it("413 es pedido muy largo", () => { expect(isTooLarge(413)).toBe(true); expect(isTooLarge(400)).toBe(false); });
});

describe("contador local de reservas", () => {
  it("suma lo que este servidor reservó en el minuto y el día, y empieza de cero al cambiar", () => {
    const c = new LocalCounter();
    c.add("g", "m1", "d1"); c.add("g", "m1", "d1");
    expect(c.get("g", "m1", "d1")).toEqual({ minute: 2, day: 2 });
    c.add("g", "m2", "d1");
    expect(c.get("g", "m2", "d1")).toEqual({ minute: 1, day: 3 });
    expect(c.get("g", "m3", "d2")).toEqual({ minute: 0, day: 0 });
    expect(c.get("otro", "m2", "d1")).toEqual({ minute: 0, day: 0 });
  });
});
