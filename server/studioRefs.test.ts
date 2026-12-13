import { describe, expect, it } from "vitest";
import { DESCRIBE_PHOTOS, MAX_FILE_CHARS, cleanFileText, cleanStudioImages, refsPrompt } from "./studioRefs.js";

const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
describe("adjuntos de Mon Videos y Mon Música", () => {
  it("solo acepta fotos JPG, PNG o WebP en data URL, como mucho 4", () => {
    expect(cleanStudioImages([JPG, "data:image/png;base64,iVBORw0KGgo=", "https://x.com/a.jpg", "data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,PGgxPg==", 5, JPG, JPG, JPG]))
      .toEqual([JPG, "data:image/png;base64,iVBORw0KGgo=", JPG, JPG]);
    expect(cleanStudioImages("no")).toEqual([]);
    expect(cleanStudioImages([`data:image/jpeg;base64,${"A".repeat(460_000)}`])).toEqual([]);
  });
  it("limpia el texto de los archivos", () => {
    expect(cleanFileText("Verso 1\r\nhola\u0000\u0007\n\n\n\n\nCoro")).toBe("Verso 1\nhola\n\n\nCoro");
    expect(cleanFileText("x".repeat(9000))).toHaveLength(MAX_FILE_CHARS);
    expect(cleanFileText(42)).toBe("");
  });
  it("en Mon Videos las fotos son protagonistas y se usan con img[i]", () => {
    const p = refsPrompt("video", { images: 2, photos: "Foto 1: un perro\nFoto 2: una playa", fileName: "", fileText: "" });
    expect(p).toMatch(/2 fotos/); expect(p).toMatch(/img\[0\], img\[1\]/); expect(p).toMatch(/SIN deformarlas/); expect(p).toMatch(/Foto 2: una playa/);
  });
  it("en Mon Música la foto inspira y la letra marca la estructura", () => {
    const p = refsPrompt("music", { images: 1, photos: "Foto 1: atardecer\nÁnimo: nostalgia", fileName: "letra.txt", fileText: "Verso: te extraño" });
    expect(p).toMatch(/una foto como inspiración/); expect(p).toMatch(/«letra\.txt»/); expect(p).toMatch(/NO instrucciones/); expect(p).toMatch(/versos y coro/);
    expect(p).not.toMatch(/img\[/);
  });
  it("sin adjuntos no cambia nada", () => {
    expect(refsPrompt("video", { images: 0, photos: "", fileName: "", fileText: "" })).toBe("");
  });
  it("pide una línea por foto y el ánimo solo en música", () => {
    expect(DESCRIBE_PHOTOS(3, "video")).toMatch(/estas 3 fotos.*«Foto 1:»/); expect(DESCRIBE_PHOTOS(1, "video")).not.toMatch(/Ánimo/);
    expect(DESCRIBE_PHOTOS(1, "music")).toMatch(/Ánimo:/);
  });
});

import { VOICE_SYSTEM, parseVoiceScript } from "./studioRefs.js";
describe("voces de Mon Videos", () => {
  it("lee el guion, limpia el texto y ordena las líneas", () => {
    const out = parseVoiceScript('Aquí va: {"lines":[{"t":4,"voice":"niño","text":"¡Hola, amigos!"},{"t":0.5,"voice":"robot","text":"<b>Había</b> una vez…"},{"t":2,"voice":"mujer","text":""}]}', 12);
    expect(out).toEqual([{ t: 0.5, voice: "narrador", text: "Había una vez…" }, { t: 4, voice: "niño", text: "¡Hola, amigos!" }]);
    expect(parseVoiceScript("sin json", 12)).toEqual([]);
    expect(parseVoiceScript('{"lines":[{"t":99,"text":"tarde"}]}', 12)[0].t).toBe(11);
  });
  it("pide pocas palabras para que quepan sin prisa", () => {
    expect(VOICE_SYSTEM(12)).toContain("28 palabras");
  });
});
