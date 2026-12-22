import { describe, expect, it, vi } from "vitest";
import { cardFromHtml, cardNote, findVideoLink, readyAnswer, safeGet, videoCard } from "./videoLinks.js";
import { buildSystemPrompt } from "./games.js";
import { isOtherModel } from "./otherModels.js";

const yes = async () => true;
const res = (body: string, init: ResponseInit = {}) => new Response(body, init);

describe("respuesta lista del informe", () => {
  const note = "[Mon IA ya revisó el enlace de video https://x que mandó la persona. Esto es lo que contiene:]\n";
  it("saca solo la respuesta, con o sin negritas", () => {
    expect(readyAnswer(`¿de qué trata?\n\n${note}RESPUESTA:\nTrata de elefantes.\nTienen trompas largas.\nDETALLE:\n1) Zoológico`)).toBe("Trata de elefantes.\nTienen trompas largas.");
    expect(readyAnswer(`${note}**RESPUESTA:** Trata de elefantes.\n\n**DETALLE:**\n1) Zoológico`)).toBe("Trata de elefantes.");
  });
  it("no responde si no se vio nada, si solo hay ficha o si lo escribió la persona", () => {
    for (const t of ["hola", "RESPUESTA:\nhola", `${note}(No se pudo revisar el contenido)`, `${note}SOLO se pudo leer la ficha pública`, undefined]) expect(readyAnswer(t)).toBe("");
  });
});

describe("enlaces de video", () => {
  it("reconoce YouTube en todas sus formas y lo deja limpio", () => {
    const clean = "https://www.youtube.com/watch?v=aI_WrEQ45R4";
    for (const t of ["jaja mira: https://youtube.com/shorts/aI_WrEQ45R4?si=NyqoeaRhNP4x49do", "https://youtu.be/aI_WrEQ45R4?t=3", "https://m.youtube.com/watch?app=desktop&v=aI_WrEQ45R4", "https://www.youtube.com/live/aI_WrEQ45R4", "youtube.com/watch?v=aI_WrEQ45R4", "[este](https://youtu.be/aI_WrEQ45R4)", "(https://youtu.be/aI_WrEQ45R4)."])
      expect(findVideoLink(t), t).toMatchObject({ url: clean, site: "youtube" });
  });
  it("reconoce otros sitios y archivos", () => {
    const cases: [string, string][] = [["https://www.tiktok.com/@a/video/7300000000000000000", "tiktok"], ["https://vm.tiktok.com/ZMabc123/", "tiktok"], ["https://www.instagram.com/reel/Cabc_1/", "instagram"], ["https://fb.watch/abc/", "facebook"], ["https://x.com/a/status/123", "x"], ["https://vimeo.com/76979871", "vimeo"], ["https://www.dailymotion.com/video/x8abc", "dailymotion"], ["https://clips.twitch.tv/Abc-1", "twitch"], ["https://ejemplo.com/a/clip.mp4?x=1", "file"]];
    for (const [u, site] of cases) expect(findVideoLink(`mira ${u}`)?.site, u).toBe(site);
  });
  it("no confunde páginas normales ni direcciones privadas", () => {
    for (const t of ["hola", "https://www.youtube.com/@canal", "https://ejemplo.com/nota", "https://www.instagram.com/usuario/", "http://127.0.0.1/a.mp4", "http://localhost/a.mp4", "yo@youtube.com/x", "https://youtube.com.malo.com/watch?v=aI_WrEQ45R4"]) expect(findVideoLink(t), t).toBeNull();
  });
  it("lee la ficha de la página y avisa que no vio el video", async () => {
    const html = `<meta property="og:title" content="Receta &amp; caf&eacute;"><meta content='https://a.com/x.jpg' property='og:image'><meta name="description" content="Paso a paso">`;
    expect(cardFromHtml(html)).toMatchObject({ thumb: "https://a.com/x.jpg", description: "Paso a paso" });
    expect(cardFromHtml(html).title).toContain("Receta & caf");
    const link = findVideoLink("https://www.tiktok.com/@a/video/73")!;
    const card = await videoCard(link, async u => ({ mime: "application/json", body: Buffer.from(u.includes("oembed") ? JSON.stringify({ title: "Baile", author_name: "Ana", thumbnail_url: "https://a.com/t.jpg" }) : "") }));
    expect(card).toMatchObject({ title: "Baile", author: "Ana" });
    expect(cardNote(link, card!)).toContain("NO se vio");
    // Solo la pantalla de inicio de sesión: no hay información.
    expect(await videoCard(findVideoLink("https://www.instagram.com/reel/Cabc/")!, async () => ({ mime: "text/html", body: Buffer.from(`<meta property="og:title" content="Instagram">`) }))).toBeNull();
  });
});

describe("descarga segura", () => {
  it("no sigue una redirección hacia una red privada", async () => {
    const fetcher = vi.fn(async () => res("", { status: 302, headers: { location: "http://169.254.169.254/latest" } }));
    expect(await safeGet("https://a.com/v.mp4", 100, 1000, { fetcher, isPublic: yes })).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("no pide nada si el nombre apunta a una dirección privada", async () => {
    const fetcher = vi.fn(async () => res("x"));
    expect(await safeGet("https://a.com/v.mp4", 100, 1000, { fetcher, isPublic: async () => false })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("respeta el tope de tamaño", async () => {
    const o = { fetcher: async () => res("x".repeat(500), { headers: { "content-type": "video/mp4" } }), isPublic: yes };
    expect(await safeGet("https://a.com/v.mp4", 100, 1000, o)).toBeNull();
    expect((await safeGet("https://a.com/v.mp4", 1000, 1000, o))?.mime).toBe("video/mp4");
  });
});

describe("comparaciones y modelos", () => {
  it("compara sin ponerse siempre al final ni inventar", () => {
    const p = buildSystemPrompt({ model: "Mon-5.5", todayIso: "2026-12-22", gamesContext: "" });
    expect(p).toContain("Comparaciones con otras IA");
    expect(p).toContain("No te pongas en último lugar por costumbre");
    expect(p).toContain("No inventes puntajes");
  });
  it("GLM 5.3 ya no está", () => expect(isOtherModel("GLM 5.3")).toBe(false));
});
