import { describe, expect, it } from "vitest";
import { VoiceMeter } from "../src/lib/voiceMeter";
const run = (levels: (t: number) => number, ms: number, step = 16) => { const m = new VoiceMeter(); for (let t = 1; t <= ms; t += step) m.add(levels(t), t); return m.spoke(ms); };
describe("VoiceMeter", () => {
  it("silencio, ruido parejo y un golpe suelto no son voz", () => { expect(run(() => 0.002, 3000)).toBe(false); expect(run(t => 0.011 + (t % 3) * 0.0003, 5000)).toBe(false); expect(run(t => (t > 1000 && t < 1060 ? 0.4 : 0.003), 3000)).toBe(false); });
  it("una palabra corta o bajita sí es voz", () => { expect(run(t => (t > 800 && t < 1100 ? 0.08 : 0.003), 2000)).toBe(true); expect(run(t => (t > 800 && t < 1500 ? 0.02 : 0.002), 2500)).toBe(true); });
  it("si no se pudo medir, no descarta la grabación", () => { expect(run(() => 0, 3000)).toBeNull(); const m = new VoiceMeter(); m.add(0.003, 1); m.add(0.003, 17); expect(m.spoke(5000)).toBeNull(); });
});
