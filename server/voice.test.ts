import { describe, expect, it } from "vitest";
import { parseAudio } from "./handlers.js";
describe("parseAudio", () => {
  it("acepta los formatos que graban los navegadores", () => {
    for (const [t, ext] of [["audio/webm;codecs=opus", "webm"], ["audio/mp4", "m4a"], ["audio/ogg;codecs=opus", "ogg"], ["audio/mpeg", "mp3"], ["audio/wav", "wav"]])
      expect(parseAudio(`data:${t};base64,AAAA`)?.ext).toBe(ext);
  });
  it("rechaza lo que no es audio", () => {
    expect(parseAudio("data:image/png;base64,AAAA")).toBeNull();
    expect(parseAudio("data:audio/x-desconocido;base64,AAAA")).toBeNull();
    expect(parseAudio(42)).toBeNull();
  });
});
