import { describe, expect, it } from "vitest";
import { GREETING_RULE, SPANISH_RULE, hasForeignScript, ongoingChatNote, stripForeignScript, userUsesForeignScript } from "./language.js";
import { siteSystemPrompt } from "./siteai.js";
import { buildSystemPrompt } from "./games.js";

const ARABIC = String.fromCharCode(0x627, 0x644, 0x645, 0x644, 0x627, 0x626, 0x645, 0x629);
const CHINESE = String.fromCharCode(0x4f60, 0x597d);

describe("idioma: solo español", () => {
  it("detecta y quita palabras en otro alfabeto, también la «e» suelta que las unía", () => {
    const bad = `Creamos un ambiente e ${ARABIC} para todos.`;
    expect(hasForeignScript(bad)).toBe(true);
    expect(stripForeignScript(bad)).toBe("Creamos un ambiente para todos.");
    expect(stripForeignScript(`Hola ${CHINESE}, ¿qué tal?`)).toBe("Hola, ¿qué tal?");
  });
  it("no toca el español normal ni el código", () => {
    const ok = "¡Hola! Soy Mon IA. Ñandú, pingüino, café.";
    expect(hasForeignScript(ok)).toBe(false);
    expect(stripForeignScript(ok)).toBe(ok);
    const code = "Mira:\n```js\nconst saludo = \"" + CHINESE + "\";\n```\nListo.";
    expect(hasForeignScript(code)).toBe(false);
    expect(stripForeignScript(code)).toBe(code);
  });
  it("respeta cuando la persona escribe en otro alfabeto", () => {
    expect(userUsesForeignScript([{ role: "user", content: `¿Qué significa ${ARABIC}?` }])).toBe(true);
    expect(userUsesForeignScript([{ role: "user", content: [{ type: "text", text: "hola" }] }])).toBe(false);
  });
  it("las instrucciones del chat y del widget piden solo español y un saludo natural", () => {
    for (const p of [siteSystemPrompt("chat", "Moncom", "moncom-lake.vercel.app"), siteSystemPrompt("code", "Moncom", "moncom-lake.vercel.app"), buildSystemPrompt({ model: "Mon-5.5", todayIso: "2026-12-13", gamesContext: "" })]) {
      expect(p).toContain(SPANISH_RULE);
      expect(p).toContain(GREETING_RULE);
      expect(p).not.toMatch(/idioma de la persona|idioma del usuario/);
    }
  });
  it("un «hola» a mitad de una charla la continúa; en un chat nuevo no agrega nada", () => {
    const talk = [{ role: "user" }, { role: "assistant" }, { role: "user" }];
    expect(ongoingChatNote(talk, true)).toContain("YA ESTÁ EMPEZADA");
    expect(ongoingChatNote([{ role: "user" }], true)).toBe("");
    expect(ongoingChatNote(talk, false)).toBe("");
    expect(GREETING_RULE).toContain("NO la reinicia");
  });
});
