// Mon Videos y Mon Música con fotos y archivos adjuntos, contra Firestore real (emulador) y proveedores simulados.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

process.env.GROQ_API_KEY = "gsk_test"; process.env.GEMINI_API_KEY = "gem_test";
const h = await import("../server/handlers.js");
const db = getFirestore();
const as = (uid: string, data: unknown) => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data, ip: "1.2.3.4" } as never);
const provider = (baseUrl: string) => ({ name: baseUrl, baseUrl, capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpd: 100000 }, models: [] });
const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
const SCENE = "ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);if(img[0]&&img[0].width){const k=Math.max(W/img[0].width,H/img[0].height)*(1+t*0.02);ctx.drawImage(img[0],(W-img[0].width*k)/2,(H-img[0].height*k)/2,img[0].width*k,img[0].height*k);}";
const SCORE = JSON.stringify({ title: "Atardecer", bpm: 90, bars: 12, tracks: [{ instrument: "piano", volume: 0.8, loop: 0, notes: [[0, 1, 60, 0.8], [1, 1, 64, 0.7]] }] });

type Call = { url: string; body: { model: string; messages: { role: string; content: unknown }[] } };
let calls: Call[] = [];
afterEach(() => vi.unstubAllGlobals());
function fake() {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as Call["body"]; calls.push({ url, body });
    const sys = String(body.messages[0]?.content ?? "");
    if (url.includes("vision.test")) return sse("Foto 1: un perro café en una playa, al centro, luz de atardecer.\nÁnimo: alegría");
    if (sys.includes("diseñador de sonido")) return sse('{"music":null,"sfx":[{"t":0,"d":8,"type":"waves","vol":0.4}]}');
    if (sys.includes("compositor de Mon Música")) return sse(SCORE);
    return sse(SCENE);
  }));
}
const textOf = (c: Call) => c.body.messages.map(m => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");

beforeAll(async () => {
  await db.doc("aiProviders/groq").set(provider("https://text.test/v1"));
  await db.doc("aiProviders/gemini").set(provider("https://vision.test/v1"));
  // Mon-5.5 escribe (sin visión); la ruta de Gemini es la única que ve imágenes.
  await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "groq", modelId: "texto" }, { providerId: "gemini", modelId: "ojos", supportsVision: true }] } });
  await db.doc("users/estudio").set({ plan: "max", planExpiresAt: Timestamp.fromMillis(Date.now() + 30 * 86400_000), displayName: "Ana" });
});

describe("Mon Videos con fotos", () => {
  it("la IA ve la foto, la escena la dibuja con img y el sonido sabe qué hay", async () => {
    fake();
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Mi perro en la playa", images: [JPG], fileText: "Escena 1: el perro corre.\nEscena 2: salta al agua.", fileName: "guion.txt" })) as { code: string; sound: { sfx: unknown[] } | null };
    expect(r.code).toContain("img[0]");
    const vision = calls.find(c => c.url.includes("vision.test") && textOf(c).includes("image_url"))!;
    expect(vision).toBeTruthy(); expect(textOf(vision)).toContain(JPG);
    const scene = calls.find(c => textOf(c).includes("director de animación"))!;
    expect(scene.url).toContain("text.test"); // escribir la escena no necesita visión
    expect(textOf(scene)).toMatch(/1 foto[\s\S]*img\[0\][\s\S]*un perro café[\s\S]*«guion\.txt»[\s\S]*salta al agua/);
    expect(textOf(scene)).not.toContain("base64"); // la foto no viaja en el pedido de la escena
    const sound = calls.find(c => textOf(c).includes("diseñador de sonido"))!;
    expect(textOf(sound)).toMatch(/un perro café/);
  });
  it("al cambiar un video con fotos, no se vuelven a enviar pero la escena sabe que siguen", async () => {
    fake();
    await h.studioCompose(as("estudio", { kind: "video", prompt: "Que sea de noche", previous: SCENE, imageCount: 2 }));
    expect(calls.some(c => c.url.includes("vision.test") && textOf(c).includes("image_url"))).toBe(false);
    expect(textOf(calls.find(c => textOf(c).includes("director de animación"))!)).toMatch(/2 fotos[\s\S]*img\[0\], img\[1\]/);
  });
  it("si ninguna ruta puede ver fotos, el video sale igual", async () => {
    await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "groq", modelId: "texto" }] } });
    fake();
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Mi perro en la playa", images: [JPG] })) as { code: string };
    expect(r.code).toContain("img[0]");
    await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "groq", modelId: "texto" }, { providerId: "gemini", modelId: "ojos", supportsVision: true }] } });
  });
});

describe("Mon Música con foto y letra", () => {
  it("compone a partir de lo que muestra la foto y de la letra", async () => {
    fake();
    const r = await h.studioCompose(as("estudio", { kind: "music", prompt: "Balada", images: [JPG], fileText: "Coro: siempre juntos", fileName: "letra.docx" })) as { score: { title: string } };
    expect(r.score.title).toBe("Atardecer");
    const ask = textOf(calls.find(c => textOf(c).includes("compositor de Mon Música"))!);
    expect(ask).toMatch(/una foto como inspiración[\s\S]*Ánimo: alegría[\s\S]*«letra\.docx»[\s\S]*siempre juntos/);
  });
  it("descarta adjuntos que no son fotos válidas", async () => {
    fake();
    await h.studioCompose(as("estudio", { kind: "music", prompt: "Balada tranquila", images: ["https://malo.com/x.jpg", "data:image/svg+xml;base64,PHN2Zz4="] }));
    expect(calls.some(c => c.url.includes("vision.test") && textOf(c).includes("image_url"))).toBe(false);
    expect(textOf(calls[calls.length - 1])).not.toMatch(/inspiración/);
  });
});

describe("corrección automática de una escena que falla", () => {
  const used = async () => Number((await db.doc(`userUsage/estudio_d${(await import("../server/router.js")).dayKey(Date.now())}`).get()).data()?.messages ?? 0);
  it("no gasta mensaje, manda el error a la IA y no vuelve a pedir el sonido", async () => {
    fake(); const before = await used();
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Mi perro", previous: "K.dragon(1)", repairError: "K.dragon is not a function" })) as { code: string; sound: unknown; usage?: unknown };
    expect(r.code).toContain("ctx."); expect(r.sound).toBeNull(); expect(r.usage).toBeUndefined();
    expect(await used()).toBe(before);
    const ask = textOf(calls.find(c => textOf(c).includes("director de animación"))!);
    expect(ask).toMatch(/FALLA al ejecutarse: «K\.dragon is not a function»[\s\S]*K\.dragon\(1\)/);
    expect(calls.some(c => textOf(c).includes("diseñador de sonido"))).toBe(false);
  });
  it(`después de ${10} correcciones en el día, cuenta como un pedido normal`, async () => {
    fake();
    for (let i = 0; i < 10; i++) await h.studioCompose(as("estudio", { kind: "video", prompt: "Mi perro", previous: "x()", repairError: "x is not defined" }));
    const before = await used();
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Mi perro", previous: "x()", repairError: "x is not defined" })) as { usage?: unknown };
    expect(r.usage).toBeTruthy(); expect(await used()).toBe(before + 1);
  });
  it("una escena hecha solo con el kit se acepta", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: { body?: string }) => sse(String(init?.body).includes("diseñador de sonido") ? "{}" : "K.sky(K.PAL.dia[0],K.PAL.dia[1]);K.mountains(.7,'#3d4f75',K.PAL.dia[1],3,1);K.ground(.85,'#3f6b2f');K.bunny(W/2,H*.9,H*.3,'#fff','saltando');")));
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Un conejito saltando" })) as { code: string };
    expect(r.code).toMatch(/^K\.sky/);
  });
});

describe("video real disponible", () => {
  it("solo se ofrece cuando el proveedor del video tiene su clave, sin revelarla", async () => {
    delete process.env.FAL_KEY;
    const off = await h.mediaAvailable(as("estudio", {})) as { video: boolean; image: boolean; edit: boolean };
    expect(off).toEqual({ video: false, image: false, edit: false });
    process.env.FAL_KEY = "fal_test";
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 61_000);
    try {
      const on = await h.mediaAvailable(as("estudio", {}));
      expect(on).toEqual({ video: true, image: true, edit: true });
      expect(JSON.stringify(on)).not.toContain("fal_test");
    } finally { vi.useRealTimers(); delete process.env.FAL_KEY; }
  });
  it("pide iniciar sesión", async () => {
    await expect(h.mediaAvailable({ data: {} } as never)).rejects.toThrow();
  });
});

describe("Mon Videos con voz", () => {
  const PCM = Buffer.alloc(4800).toString("base64");
  function fakeVoice(script: string) {
    const seen: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
      seen.push(url);
      if (url.includes("generativelanguage.googleapis.com")) {
        const voice = JSON.parse(String(init?.body)).generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName;
        seen.push(`voz:${voice}`);
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: PCM, mimeType: "audio/L16;rate=24000" } }] } }] }), { status: 200 });
      }
      const body = JSON.parse(String(init?.body ?? "{}")) as Call["body"]; const sys = String(body.messages?.[0]?.content ?? "");
      if (sys.includes("guionista de voz")) return sse(script);
      if (sys.includes("diseñador de sonido")) { seen.push(`sonido:${String(body.messages[1].content).includes("dejar espacio a la voz")}`); return sse('{"music":null,"sfx":[{"t":0,"d":8,"type":"wind","vol":0.3}]}'); }
      seen.push(`escena:${String(body.messages[1].content).includes("alguien habla")}`);
      return sse(SCENE);
    }));
    return seen;
  }
  it("con «Con voz» escribe las frases y devuelve el audio de cada una", async () => {
    const seen = fakeVoice('{"lines":[{"t":0.5,"voice":"narradora","text":"Había una vez un conejito."},{"t":3,"voice":"niño","text":"¡Hola, amigos!"}]}');
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Un conejito que saluda y dice hola", voice: true })) as { voice?: { text: string; voice: string; audio: string; type: string }[] };
    expect(r.voice?.map(v => v.text)).toEqual(["Había una vez un conejito.", "¡Hola, amigos!"]);
    expect(r.voice?.[0].type).toBe("audio/wav"); expect(r.voice?.[0].audio.length).toBeGreaterThan(100);
    expect(seen).toContain("voz:Kore"); expect(seen).toContain("voz:Puck");
    expect(seen).toContain("sonido:true"); expect(seen).toContain("escena:true");
  });
  it("sin pedirlo no se crea ninguna voz", async () => {
    const seen = fakeVoice('{"lines":[{"t":0.5,"voice":"narrador","text":"No debería oírse."}]}');
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Un conejito saltando" })) as { voice?: unknown };
    expect(r.voice).toBeUndefined();
    expect(seen.some(u => u.startsWith("voz:"))).toBe(false); expect(seen).toContain("escena:false");
  });
  it("si la voz falla, el video sale igual y avisa", async () => {
    fakeVoice("no es json");
    const r = await h.studioCompose(as("estudio", { kind: "video", prompt: "Un narrador cuenta", voice: true })) as { code?: string; voice?: unknown; voiceError?: string };
    expect(r.code).toBeTruthy(); expect(r.voice).toBeUndefined(); expect(r.voiceError).toContain("sin voz");
  });
});
