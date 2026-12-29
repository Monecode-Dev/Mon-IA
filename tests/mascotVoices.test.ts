import { afterEach, describe, expect, it, vi } from "vitest";
import { MASCOTS, PITCH, isMascot, mascotSpeak, mascotVoice } from "../src/lib/mascots/cast";
import { ids, phones } from "../src/lib/mascots/phones";
import { spoken } from "../src/lib/mascots/spoken";
import { DEFAULT_VOICE, readVoice } from "../src/lib/voiceMode";

const voice = (lang: string, name = lang) => ({ lang, name, voiceURI: name }) as SpeechSynthesisVoice;
function fakeSpeech(voices = [voice("en-US"), voice("es-ES"), voice("es-MX")]) {
  const said: { text: string; pitch: number; rate: number; lang: string; onend?: () => void }[] = []; const cancel = vi.fn();
  vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; pitch = 1; rate = 1; lang = ""; constructor(t: string) { this.text = t; } });
  vi.stubGlobal("speechSynthesis", { getVoices: () => voices, speak: (u: never) => said.push(u), cancel });
  return { said, cancel };
}
afterEach(() => vi.unstubAllGlobals());

describe("voces de los personajes", () => {
  it("están los cinco, cada uno con su tono original", () => {
    expect(MASCOTS.map(m => m.id)).toEqual(["cody", "phony", "tabsy", "calc", "arduy"]);
    expect(PITCH).toEqual({ cody: 1.3, phony: 1.6, calc: 0.8, tabsy: 1.15, arduy: 1.75 });
    expect(new Set(Object.values(PITCH)).size).toBe(5);
  });
  it("la voz original usa español de América y el tono del personaje", () => {
    const { said } = fakeSpeech(); const end = vi.fn();
    mascotSpeak("Hola", "phony", false, 1.2, end);
    expect(said[0]).toMatchObject({ text: "Hola", pitch: 1.6, rate: 1.2, lang: "es-MX" });
    said[0].onend!(); said[0].onend!(); expect(end).toHaveBeenCalledTimes(1);
  });
  it("si la voz humana no está bajada, habla con la original en vez de quedarse callada", async () => {
    const { said } = fakeSpeech(); mascotSpeak("Hola", "calc", true, 1, () => undefined);
    await vi.waitFor(() => expect(said).toHaveLength(1)); expect(said[0].pitch).toBe(0.8);
  });
  it("callarla no avisa que terminó", () => {
    const { said, cancel } = fakeSpeech(); const end = vi.fn(); const hush = mascotSpeak("Hola", "cody", false, 1, end);
    hush(); said[0].onend!(); expect(cancel).toHaveBeenCalled(); expect(end).not.toHaveBeenCalled();
  });
  it("sin voces en español no se rompe", () => { expect(mascotVoice([voice("en-US")])).toBeUndefined(); });
  it("lee «Mon IA» bien y lo convierte en sonidos", () => {
    expect(spoken("Soy Mon IA")).toBe("Soy Mon i a"); const s = ids(phones(spoken("Soy Mon IA."))); expect(s[0]).toBe(1); expect(s.at(-1)).toBe(2); expect(s.length).toBeGreaterThan(15);
  });
  it("unos ajustes viejos o dañados siguen sirviendo", () => {
    const store = (v: string) => vi.stubGlobal("localStorage", { getItem: () => v });
    store('{"engine":"navegador","rate":1}'); expect(readVoice()).toMatchObject({ engine: "navegador", mascot: "cody", human: false });
    store('{"engine":"personaje","mascot":"nadie","human":"si"}'); expect(readVoice()).toMatchObject({ mascot: "cody", human: false });
    store("{roto"); expect(readVoice()).toEqual(DEFAULT_VOICE); expect(isMascot("tabsy")).toBe(true);
  });
});
