import { describe, expect, it } from "vitest";
import { DEFAULT_MEDIA, cleanVideoSource, editRequest, findMediaUrl, normalizeMedia, safeProviderUrl, veoOperationUrl, videoRequest } from "./media.js";

describe("media", () => {
  it("normaliza ajustes", () => {
    expect(normalizeMedia(undefined)).toEqual(DEFAULT_MEDIA);
    const s = normalizeMedia({ video: { provider: "runway", falModel: "../x" }, perDay: { free: 500 } });
    expect(s.video.provider).toBe("runway"); expect(s.video.falModel).toBe(DEFAULT_MEDIA.video.falModel); expect(s.perDay.free).toBe(100);
  });
  it("encuentra la URL del resultado", () => {
    expect(findMediaUrl({ video: { url: "https://v3.fal.media/files/a/b.mp4" } }, "video")).toBe("https://v3.fal.media/files/a/b.mp4");
    expect(findMediaUrl({ audio: { url: "https://x.fal.media/a" } }, "music")).toBe("https://x.fal.media/a");
    expect(findMediaUrl(["https://dnznrvs05pmza.cloudfront.net/x.mp4?t=1"], "video")).toBe("https://dnznrvs05pmza.cloudfront.net/x.mp4?t=1");
    expect(findMediaUrl({ nothing: 1 }, "video")).toBeNull();
  });
  it("solo sigue URLs de los proveedores", () => {
    expect(safeProviderUrl("https://queue.fal.run/fal-ai/veo3/requests/1/status")).toBeTruthy();
    expect(safeProviderUrl("https://evil.example/x")).toBeNull();
    expect(veoOperationUrl("models/veo-3/operations/abc123")).toContain("generativelanguage.googleapis.com");
    expect(veoOperationUrl("https://evil")).toBeNull();
  });
  it("arma el cuerpo de cada proveedor", () => {
    expect(videoRequest("runway", "gen4.5", "hola mundo", true).body).toMatchObject({ ratio: "720:1280", duration: 5 });
    expect(videoRequest("fal", "fal-ai/veo3/fast", "hola", false).url).toBe("https://queue.fal.run/fal-ai/veo3/fast");
  });
});

describe("cadenas de modelos", () => {
  it("convierte la configuración vieja en principal", () => {
    const s = normalizeMedia({ video: { provider: "runway", runwayModel: "gen4.5" } });
    expect(s.videoChain).toEqual([{ provider: "runway", model: "gen4.5" }]);
    expect(s.editChain).toEqual(["google/gemini-omni-flash/edit"]);
    expect(s.musicChain).toEqual(["fal-ai/lyria2"]);
  });
  it("respeta principal y respaldos sin repetidos", () => {
    const s = normalizeMedia({ videoChain: [{ provider: "fal", model: "a/b" }, { provider: "fal", model: "a/b" }, { provider: "veo", model: "veo-3" }, { provider: "x", model: "y" }], tools: { judge: ["Mon-5.5", "Mon-5.5", "../x"] } });
    expect(s.videoChain).toEqual([{ provider: "fal", model: "a/b" }, { provider: "veo", model: "veo-3" }]);
    expect(s.tools.judge).toEqual(["Mon-5.5"]);
  });
  it("valida el video a editar", () => {
    expect(cleanVideoSource("https://v3.fal.media/files/x.mp4")).toBe("https://v3.fal.media/files/x.mp4");
    expect(cleanVideoSource("http://x.com/a.mp4")).toBeNull();
    expect(cleanVideoSource("data:video/mp4;base64,AAAA")).toBe("data:video/mp4;base64,AAAA");
    expect(cleanVideoSource("data:text/html;base64,AAAA")).toBeNull();
    expect(editRequest("google/gemini-omni-flash/edit", "hazlo anime", "https://a.b/c.mp4").body.prompt).toContain("Mantén todo lo demás igual");
  });
});
