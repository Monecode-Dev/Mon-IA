import { afterEach, describe, expect, it, vi } from "vitest";
import { connectorAvailable, connectorById, monplaysUrl, CONNECTORS } from "./connectors.js";
import { ConnectorError, describeWrite, monplaysGameId, runAction } from "./connectorActions.js";

const def = CONNECTORS.find(c => c.id === "monplays")!;
afterEach(() => { vi.unstubAllGlobals(); delete process.env.MONPLAYS_URL; });

describe("conector MonPlays", () => {
  it("solo se ofrece cuando el dueño puso la dirección de MonPlays", () => {
    expect(monplaysUrl({})).toBeNull();
    expect(monplaysUrl({ MONPLAYS_URL: "http://inseguro.com" })).toBeNull();
    expect(monplaysUrl({ MONPLAYS_URL: "https://monplays-abc.vercel.app/" })).toBe("https://monplays-abc.vercel.app");
    expect(connectorAvailable(def, {})).toBe(false);
    expect(connectorAvailable(def, { MONPLAYS_URL: "https://monplays-abc.vercel.app" })).toBe(true);
    expect(connectorById("monplays")).toBeNull(); // en las pruebas no hay dirección
    expect(def.actions.filter(a => a.write).map(a => a.id)).toEqual(["publish", "remove"]);
  });
  it("entiende el código o el enlace del juego", () => {
    expect(monplaysGameId("abcd2345")).toBe("abcd2345");
    expect(monplaysGameId("https://monplays.vercel.app/j/ABcd2345?x=1")).toBe("abcd2345");
    expect(monplaysGameId("nada")).toBeNull();
  });
  it("publica un juego y da el enlace y la clave", async () => {
    process.env.MONPLAYS_URL = "https://mp.example.com";
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { body?: string }) => { calls.push({ url, body: JSON.parse(init.body ?? "{}") }); return new Response(JSON.stringify({ id: "abcd2345", secret: "clave-secreta", version: 1 }), { status: 200 }); });
    const out = await runAction(def, "publish", { title: "Saltarín", html: "<canvas></canvas>" }, {});
    expect(calls[0].url).toBe("https://mp.example.com/api/games");
    expect(calls[0].body).toEqual({ action: "publish", html: "<canvas></canvas>", title: "Saltarín" });
    expect(out).toContain("https://mp.example.com/j/abcd2345");
    expect(out).toContain("clave-secreta");
  });
  it("actualizar pide la clave y no la muestra en la tarjeta", async () => {
    process.env.MONPLAYS_URL = "https://mp.example.com";
    await expect(runAction(def, "publish", { html: "<p>", id: "abcd2345" }, {})).rejects.toThrow(ConnectorError);
    const card = describeWrite(def, "publish", { html: "<p>", id: "abcd2345", secret: "clave-secreta", title: "X" });
    expect(card).toContain("Actualizar");
    expect(card).not.toContain("clave-secreta");
  });
  it("explica el error de MonPlays (p. ej. clave equivocada)", async () => {
    process.env.MONPLAYS_URL = "https://mp.example.com";
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "Esa clave no es la de este juego" }), { status: 403 }));
    await expect(runAction(def, "remove", { id: "abcd2345", secret: "mala" }, {})).rejects.toThrow("Esa clave no es la de este juego");
  });
});
