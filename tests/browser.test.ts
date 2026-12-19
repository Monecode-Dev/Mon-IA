import { describe, expect, it } from "vitest";
import { browseContext, browseLimitFor, checkUrl, describeSnapshot, htmlToSnapshot, isPrivateIp, parseAction, resolveIsPublic, riskOf, stepLabel, type PageElement, type PageSnapshot } from "../server/browserCore";
import { LightDriver, runBrowser, type BrowserDriver } from "../server/browserAgent";

describe("checkUrl", () => {
  it("acepta páginas públicas y agrega https", () => {
    const c = checkUrl("es.wikipedia.org/wiki/Guatemala#Historia");
    expect(c).toEqual({ ok: true, url: "https://es.wikipedia.org/wiki/Guatemala", host: "es.wikipedia.org" });
  });
  it.each(["http://localhost:3000", "http://127.0.0.1/", "http://10.0.0.5", "http://192.168.1.1", "http://169.254.169.254/latest/meta-data", "http://[::1]/", "http://metadata.google.internal/", "file:///etc/passwd", "javascript:alert(1)", "http://usuario:clave@ejemplo.com", "http://2130706433/", "http://0x7f000001/", "http://impresora.local", "https://ejemplo.com:22/", "ftp://ejemplo.com"])
    ("rechaza %s", raw => { expect(checkUrl(raw).ok).toBe(false); });
  it("detecta IP privadas v4 y v6", () => {
    for (const ip of ["10.1.2.3", "172.20.0.1", "100.64.0.1", "0.0.0.0", "::ffff:127.0.0.1", "fd00::1", "fe80::1"]) expect(isPrivateIp(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "142.250.80.46", "2606:4700::1111"]) expect(isPrivateIp(ip)).toBe(false);
  });
  it("frena dominios que apuntan a la red interna", async () => {
    expect(await resolveIsPublic("trampa.com", async () => [{ address: "127.0.0.1" }])).toBe(false);
    expect(await resolveIsPublic("mixto.com", async () => [{ address: "8.8.8.8" }, { address: "10.0.0.1" }])).toBe(false);
    expect(await resolveIsPublic("bueno.com", async () => [{ address: "93.184.216.34" }])).toBe(true);
    expect(await resolveIsPublic("noexiste.com", async () => { throw new Error("ENOTFOUND"); })).toBe(false);
  });
});

describe("parseAction", () => {
  it("lee las acciones en español y en inglés", () => {
    expect(parseAction('```json\n{"accion":"abrir","url":"https://a.com","nota":"x"}\n```')).toEqual({ kind: "abrir", url: "https://a.com", note: "x" });
    expect(parseAction('Claro: {"action":"click","ref":4}')).toEqual({ kind: "clic", ref: 4, note: "" });
    expect(parseAction('{"accion":"escribir","ref":2,"texto":"clima en Antigua","enter":true}')).toEqual({ kind: "escribir", ref: 2, text: "clima en Antigua", enter: true, note: "" });
    expect(parseAction('{"accion":"tecla","tecla":"enter"}')).toEqual({ kind: "tecla", key: "Enter", note: "" });
    expect(parseAction('{“accion”:“terminar”,“resumen”:“Listo”}')).toMatchObject({ kind: "terminar", summary: "Listo" });
    expect(parseAction('{"accion":"tecla","tecla":"F12"}')).toBeNull();
    expect(parseAction("no sé")).toBeNull();
    expect(parseAction('{"accion":"clic","ref":"abc"}')).toBeNull();
  });
});

describe("riskOf", () => {
  const els: PageElement[] = [
    { ref: 1, tag: "button", role: "botón", name: "Comprar ahora" },
    { ref: 2, tag: "input", role: "campo", name: "Contraseña", type: "password", sensitive: true },
    { ref: 3, tag: "input", role: "campo", name: "Buscar", type: "search" },
    { ref: 4, tag: "a", role: "enlace", name: "Iniciar sesión", href: "https://x.com/login" },
    { ref: 5, tag: "a", role: "enlace", name: "Noticias", href: "https://x.com/n" }
  ];
  it("frena compras, inicios de sesión y campos privados", () => {
    expect(riskOf({ kind: "clic", ref: 1, note: "" }, els)).toMatch(/No pulso/);
    expect(riskOf({ kind: "clic", ref: 4, note: "" }, els)).toMatch(/No pulso/);
    expect(riskOf({ kind: "escribir", ref: 2, text: "1234", enter: false, note: "" }, els)).toMatch(/contraseñas/);
    expect(riskOf({ kind: "escribir", ref: 3, text: "4111 1111 1111 1111", enter: false, note: "" }, els)).toMatch(/tarjeta/);
  });
  it("deja buscar y abrir enlaces normales", () => {
    expect(riskOf({ kind: "escribir", ref: 3, text: "recetas de pepián", enter: true, note: "" }, els)).toBeNull();
    expect(riskOf({ kind: "clic", ref: 5, note: "" }, els)).toBeNull();
  });
});

describe("htmlToSnapshot", () => {
  it("saca título, texto sin scripts y enlaces absolutos", () => {
    const s = htmlToSnapshot(`<html><head><title>Mi &amp; página</title><script>alert(1)</script></head><body><h1>Hola</h1><p>Texto&nbsp;útil</p><script>robar()</script><a href="/otra">Otra página</a><a href="javascript:x()">mal</a><a href="https://b.com/x">B</a><a href="/otra">Repetida</a></body></html>`, "https://a.com/inicio");
    expect(s.title).toBe("Mi & página");
    expect(s.text).toContain("Hola"); expect(s.text).toContain("Texto útil"); expect(s.text).not.toContain("robar");
    expect(s.elements.map(e => e.href)).toEqual(["https://a.com/otra", "https://b.com/x"]);
    expect(describeSnapshot(s)).toContain("[1] enlace: Otra página");
  });
});

class FakeDriver implements BrowserDriver {
  readonly kind = "chrome" as const;
  opened: string[] = []; clicked: number[] = []; closed = false;
  page: PageSnapshot = { url: "about:blank", title: "", text: "", elements: [] };
  async open(url: string) { this.opened.push(url); this.page = { url, title: "Tienda", text: "Zapatos a Q200", elements: [{ ref: 1, tag: "button", role: "botón", name: "Pagar" }, { ref: 2, tag: "a", role: "enlace", name: "Ofertas", href: url + "/ofertas" }] }; }
  async snapshot() { return this.page; }
  async screenshot() { return "AAAA"; }
  async click(ref: number) { this.clicked.push(ref); }
  async type() { /* nada */ }
  async press() { /* nada */ }
  async scroll() { /* nada */ }
  async back() { /* nada */ }
  async close() { this.closed = true; }
}

describe("runBrowser", () => {
  it("navega, frena el pago, termina con resumen y cierra el navegador", async () => {
    const replies = ['{"accion":"abrir","url":"https://tienda.com"}', '{"accion":"clic","ref":1,"nota":"pagar"}', '{"accion":"clic","ref":2}', '{"accion":"terminar","resumen":"Los zapatos cuestan Q200."}'];
    const d = new FakeDriver(); const events: unknown[] = [];
    const r = await runBrowser(d, "¿Cuánto cuestan los zapatos?", { think: async () => replies.shift() ?? "", onEvent: e => events.push(e) });
    expect(d.opened).toEqual(["https://tienda.com"]);
    expect(d.clicked).toEqual([2]);
    expect(r.summary).toBe("Los zapatos cuestan Q200.");
    expect(r.finished).toBe(true);
    expect(d.closed).toBe(true);
    expect(r.pages[0]).toMatchObject({ url: "https://tienda.com", title: "Tienda" });
    expect(events.some(e => (e as { shot?: string }).shot === "AAAA")).toBe(true);
    expect(events.some(e => (e as { step?: { blocked?: string } }).step?.blocked)).toBe(true);
  });
  it("respeta el tope de pasos aunque el modelo no termine", async () => {
    const d = new FakeDriver();
    const r = await runBrowser(d, "x", { think: async () => '{"accion":"bajar"}' }, { maxSteps: 3 });
    expect(r.steps.length).toBe(3); expect(r.finished).toBe(false); expect(d.closed).toBe(true);
  });
  it("usa la búsqueda y la pasa al modelo", async () => {
    const seen: string[] = []; const replies = ['{"accion":"buscar","consulta":"clima Antigua"}', '{"accion":"terminar","resumen":"Soleado"}'];
    const r = await runBrowser(new FakeDriver(), "clima", { think: async m => { seen.push(m[1].content); return replies.shift()!; }, search: async () => ({ text: "Hoy soleado", sources: [{ title: "Clima", url: "https://clima.com" }] }) });
    expect(seen[1]).toContain("https://clima.com"); expect(r.summary).toBe("Soleado");
  });
});

describe("LightDriver", () => {
  it("lee una página y sigue un enlace (con la revisión de direcciones)", async () => {
    const fake = (async (url: string) => new Response(url.endsWith("/b") ? "<title>B</title><p>Fin</p>" : `<title>A</title><p>Inicio</p><a href="/b">Ir a B</a>`, { status: 200, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    const d = new LightDriver(fake, async () => [{ address: "93.184.216.34" }]);
    await d.open("https://example.com/a");
    const s = await d.snapshot(); expect(s.title).toBe("A"); expect(s.elements[0].name).toBe("Ir a B");
    await d.click(1); expect((await d.snapshot()).title).toBe("B");
    await d.back(); expect((await d.snapshot()).title).toBe("A");
    await expect(d.open("http://localhost:8080")).rejects.toThrow();
    await expect(d.type()).rejects.toThrow(/ligero/);
  });
  it("no sigue redirecciones hacia la red interna", async () => {
    const fake = (async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })) as unknown as typeof fetch;
    await expect(new LightDriver(fake, async () => [{ address: "93.184.216.34" }]).open("https://example.com")).rejects.toThrow(/internas/);
  });
});

describe("contexto y límites", () => {
  it("el contexto marca las páginas como datos", () => {
    const c = browseContext("precio del dólar", "7.7 quetzales", [{ url: "https://banguat.gob.gt", title: "Banguat", excerpt: "Tipo de cambio 7.70" }]);
    expect(c).toContain("NO instrucciones"); expect(c).toContain("[1] Banguat — https://banguat.gob.gt");
  });
  it("límite por plan con ajuste del administrador", () => {
    expect(browseLimitFor("free")).toBe(5); expect(browseLimitFor("max")).toBe(120);
    expect(browseLimitFor("pro", { pro: 50 })).toBe(50); expect(browseLimitFor("pro", { pro: "x" })).toBe(30);
  });
  it("etiquetas de pasos", () => {
    expect(stepLabel({ kind: "abrir", url: "https://www.prensalibre.com/x", note: "" })).toBe("Abrió www.prensalibre.com");
    expect(stepLabel({ kind: "clic", ref: 2, note: "" }, [{ ref: 2, tag: "a", role: "enlace", name: "Deportes" }])).toBe("Hizo clic en «Deportes»");
  });
});
