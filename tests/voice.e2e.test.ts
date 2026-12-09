// Dictado por voz: transcripción con Whisper (Groq simulado) contra Firestore (emulador):  npm run test:e2e
import { afterEach, describe, expect, it, vi } from "vitest";

process.env.GROQ_API_KEY = "gsk_test";
const h = await import("../server/handlers.js");
const user = (data: unknown, uid = "voz1", provider = "google.com") => ({ auth: { uid, token: { firebase: { sign_in_provider: provider } } }, data } as never);
const AUDIO = `data:audio/webm;codecs=opus;base64,${Buffer.from("audio falso").toString("base64")}`;
afterEach(() => vi.unstubAllGlobals());

describe("transcribe", () => {
  it("envía el audio a Whisper de Groq y devuelve el texto", async () => {
    let sent: FormData | null = null; let url = ""; let auth = "";
    vi.stubGlobal("fetch", vi.fn(async (u: string, init: RequestInit) => { url = u; sent = init.body as FormData; auth = (init.headers as Record<string, string>).Authorization; return new Response(JSON.stringify({ text: " Hola, ¿quién es Pingüi? " }), { status: 200 }); }));
    const r = await h.transcribe(user({ audio: AUDIO, lang: "es" })) as { text: string };
    expect(r.text).toBe("Hola, ¿quién es Pingüi?");
    expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect(auth).toBe("Bearer gsk_test");
    expect(sent!.get("model")).toBe("whisper-large-v3-turbo");
    expect(sent!.get("language")).toBe("es");
    expect(String(sent!.get("prompt"))).toContain("Pingüi");
    expect((sent!.get("file") as File).name).toBe("dictado.webm");
  });
  it("rechaza audio no válido, sin sesión y el límite diario de invitados", async () => {
    await expect(h.transcribe(user({ audio: "data:text/html;base64,PGI+" }))).rejects.toThrow(/Audio no válido/);
    await expect(h.transcribe(user({ audio: `data:audio/webm;base64,${"A".repeat(h.MAX_AUDIO_CHARS)}` }))).rejects.toThrow(/Audio no válido/);
    await expect(h.transcribe({ auth: null, data: { audio: AUDIO } } as never)).rejects.toThrow();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ text: "ok" }), { status: 200 })));
    for (let i = 0; i < h.STT_PER_DAY.guest; i++) await h.transcribe(user({ audio: AUDIO }, "invitado1", "anonymous"));
    await expect(h.transcribe(user({ audio: AUDIO }, "invitado1", "anonymous"))).rejects.toThrow(/límite/);
  });
  it("si Groq falla no gasta el cupo y da un mensaje claro", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("rate", { status: 429 })));
    await expect(h.transcribe(user({ audio: AUDIO }, "voz2"))).rejects.toThrow(/saturado/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ text: "bien" }), { status: 200 })));
    expect((await h.transcribe(user({ audio: AUDIO }, "voz2")) as { text: string }).text).toBe("bien");
  });
  it("sin clave de Groq avisa para usar el dictado del navegador", async () => {
    const old = process.env.GROQ_API_KEY; process.env.GROQ_API_KEY = "";
    try { await expect(h.transcribe(user({ audio: AUDIO }, "voz3"))).rejects.toMatchObject({ details: { kind: "stt-unavailable" } }); }
    finally { process.env.GROQ_API_KEY = old; }
  });
});
