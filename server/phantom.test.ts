import { describe, expect, it } from "vitest";
import { hintShare, realSpeech } from "./phantom.js";
const HINT = "Mon IA, Clan Peluche, Mone, Pingüi, Zorry, Mon Code, Mon Pics, Kunan, Black Flash.";
const seg = (text: string, no_speech_prob: number, avg_logprob: number) => ({ text, no_speech_prob, avg_logprob, compression_ratio: 1 });
const one = (t: string, q: number, s: number) => realSpeech(t, [seg(t, q, s)], HINT);
describe("palabras inventadas en silencio", () => {
  it("descarta el eco de la pista, también deformado", () => {
    expect(one("Clan Pez, Kunan, ehgs", 0.7, -1.1)).toBe(""); expect(one("Clan Peluche, Kunan.", 0.35, -0.4)).toBe("");
    expect(one("Mon IA, Clan Peluche, Mone, Pingüi, Zorry", 0.05, -0.1)).toBe(""); expect(one("Subtítulos realizados por la comunidad de Amara.org", 0.1, -0.2)).toBe("");
  });
  it("respeta los nombres del Clan cuando sí se dicen", () => {
    expect(one("Kunan", 0.02, -0.2)).toBe("Kunan"); expect(one("Clan Peluche", 0.03, -0.2)).toBe("Clan Peluche");
    expect(one("¿Quién gana, Kunan o Zorry?", 0.3, -0.4)).toBe("¿Quién gana, Kunan o Zorry?"); expect(one("abre Mon Code", 0.05, -0.3)).toBe("abre Mon Code");
    expect(one("Sí", 0.1, -0.5)).toBe("Sí"); expect(one("gracias", 0.1, -0.3)).toBe("gracias");
  });
  it("quita solo el trozo inventado de un audio con voz", () => {
    const a = seg(" Hola, ¿cómo estás?", 0.02, -0.2), b = seg(" Clan Peluche, Kunan.", 0.8, -1);
    expect(realSpeech("Hola, ¿cómo estás? Clan Peluche, Kunan.", [a, b], HINT)).toBe("Hola, ¿cómo estás?");
  });
  it("sin datos del modelo solo quita lo evidente", () => { expect(realSpeech("Hola, ¿quién es Pingüi?", undefined, HINT)).toBe("Hola, ¿quién es Pingüi?"); expect(realSpeech("", undefined, HINT)).toBe(""); expect(hintShare("Clan Pez Kunan ehgs", HINT)).toBe(0.5); });
});
