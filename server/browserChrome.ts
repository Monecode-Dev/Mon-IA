// Mon Navegador completo: Chromium sin ventana (puppeteer-core + @sparticuz/chromium) dentro de la función api/browse.
// Una sola copia de Chromium por instancia; cada sesión usa un contexto aislado (como una ventana de incógnito)
// y se cierra al terminar. Toda dirección que pida la página pasa por la misma revisión que las del agente.
import chromium from "@sparticuz/chromium";
import puppeteer, { type Browser, type BrowserContext, type Page } from "puppeteer-core";
import { checkUrl, isSensitiveField, type PageSnapshot } from "./browserCore.js";
import { safeUrl, setChromeLauncher, type BrowserDriver } from "./browserAgent.js";
import { lookup } from "node:dns/promises";
import { isPrivateIp } from "./browserCore.js";

const MAX_SESSIONS = Number(process.env.MON_BROWSER_SESSIONS) > 0 ? Number(process.env.MON_BROWSER_SESSIONS) : 3;
const VIEW = { width: 1280, height: 800 };
let shared: Promise<Browser> | null = null;
let active = 0; const waiting: (() => void)[] = [];

async function getBrowser(): Promise<Browser> {
  if (shared) {
    const b = await shared.catch(() => null);
    if (b?.connected) return b;
    shared = null;
  }
  shared = (async () => {
    const executablePath = process.env.MON_CHROME_PATH || await chromium.executablePath();
    const b = await puppeteer.launch({
      args: await puppeteer.defaultArgs({ args: [...chromium.args, "--disable-dev-shm-usage", "--no-first-run", "--mute-audio", "--disable-notifications", "--deny-permission-prompts"], headless: "shell" }),
      executablePath, headless: "shell", defaultViewport: VIEW, protocolTimeout: 30_000
    });
    b.on("disconnected", () => { shared = null; });
    return b;
  })();
  return shared;
}

async function acquire(): Promise<void> {
  if (active < MAX_SESSIONS) { active++; return; }
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => { const i = waiting.indexOf(go); if (i >= 0) waiting.splice(i, 1); reject(new Error("El navegador está ocupado")); }, 20_000);
    const go = () => { clearTimeout(t); active++; resolve(); };
    waiting.push(go);
  });
}
function release() { active = Math.max(0, active - 1); waiting.shift()?.(); }

// Se ejecuta DENTRO de la página (como texto, para no mezclar tipos del navegador con los del servidor):
// numera lo que se puede tocar y saca el texto visible.
type RawSnap = { url: string; title: string; text: string; elements: { ref: number; tag: string; role: string; name: string; type?: string; href?: string; pw?: boolean }[] };
const SNAPSHOT_JS = `(() => {
  const sel = "a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=option],[contenteditable=true],[onclick]";
  document.querySelectorAll("[data-mon-ref]").forEach(e => e.removeAttribute("data-mon-ref"));
  const out = [];
  const roles = { a: "enlace", button: "botón", input: "campo", select: "lista", textarea: "texto", summary: "botón" };
  for (const el of Array.from(document.querySelectorAll(sel))) {
    if (out.length >= 80) break;
    const r = el.getBoundingClientRect(); const st = getComputedStyle(el);
    if (r.width < 4 || r.height < 4 || st.visibility === "hidden" || st.display === "none" || Number(st.opacity) === 0) continue;
    if (r.bottom < -200 || r.top > innerHeight * 2.5) continue;
    const tag = el.tagName.toLowerCase();
    const type = tag === "input" ? (el.type || "text") : undefined;
    if (type === "hidden") continue;
    const lab = el.labels && el.labels[0] ? el.labels[0].innerText : "";
    const img = el.querySelector("img");
    const label = el.getAttribute("aria-label") || lab || el.getAttribute("title") || el.getAttribute("placeholder") || el.getAttribute("alt") || (tag === "input" && type !== "password" ? el.value : "") || el.innerText || (img ? img.getAttribute("alt") || "" : "");
    const name = String(label || "").replace(/\\s+/g, " ").trim().slice(0, 100) || (type ? "campo " + type : tag);
    const ref = out.length + 1; el.setAttribute("data-mon-ref", String(ref));
    const item = { ref, tag, role: el.getAttribute("role") || roles[tag] || "elemento", name };
    if (type) item.type = type;
    if (tag === "a") item.href = el.href;
    if (type === "password" || (el.getAttribute("autocomplete") || "").includes("cc-")) item.pw = true;
    out.push(item);
  }
  const text = ((document.body && document.body.innerText) || "").replace(/\\n{3,}/g, "\\n\\n").slice(0, 12000);
  return { url: location.href, title: document.title, text, elements: out };
})()`;
const markJs = (n: number, on: boolean) => `(() => { const el = document.querySelector('[data-mon-ref="${n}"]'); if (!el) return; ${on ? 'el.dataset.monOutline = el.style.outline; el.style.outline = "3px solid #7c5cff"; el.style.outlineOffset = "2px";' : 'el.style.outline = el.dataset.monOutline || ""; el.style.outlineOffset = "";'} })()`;

/** Lo poco del DOM que se usa dentro de evaluate (el servidor no carga los tipos del navegador). */
type DomEl = { type?: string; value?: string; getAttribute(n: string): string | null; removeAttribute(n: string): void; scrollIntoView(o: object): void };

export class ChromeDriver implements BrowserDriver {
  readonly kind = "chrome" as const;
  private hostOk = new Map<string, boolean>();
  private closed = false;
  constructor(private ctx: BrowserContext, private page: Page) {}

  static async create(): Promise<ChromeDriver> {
    await acquire();
    let ctx: BrowserContext | null = null;
    try {
      const browser = await getBrowser();
      ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      const d = new ChromeDriver(ctx, page);
      await d.setup();
      return d;
    } catch (e) { await ctx?.close().catch(() => undefined); release(); throw e; }
  }
  private async allowed(raw: string): Promise<boolean> {
    if (/^(data|blob|about):/i.test(raw)) return true;
    const c = checkUrl(raw); if (!c.ok) return false;
    const known = this.hostOk.get(c.host); if (known !== undefined) return known;
    let ok = !isPrivateIp(c.host);
    if (ok && !/^[\d.]+$/.test(c.host) && !c.host.includes(":")) {
      try { const all = await lookup(c.host, { all: true }); ok = all.length > 0 && all.every(a => !isPrivateIp(a.address)); } catch { ok = false; }
    }
    this.hostOk.set(c.host, ok); return ok;
  }
  private async setup() {
    const p = this.page;
    await p.setViewport(VIEW);
    await p.setUserAgent((await p.browser().userAgent()).replace("HeadlessChrome", "Chrome"));
    await p.setExtraHTTPHeaders({ "Accept-Language": "es-419,es;q=0.9,en;q=0.7" });
    p.setDefaultNavigationTimeout(25_000); p.setDefaultTimeout(10_000);
    // Las pestañas nuevas se abren en la misma; nada de descargas ni ventanas emergentes.
    await p.evaluateOnNewDocument("window.open = function (u) { if (u) location.href = String(u); return null; };");
    const cdp = await p.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "deny" }).catch(() => undefined);
    p.on("dialog", d => { void d.dismiss().catch(() => undefined); });
    await p.setRequestInterception(true);
    p.on("request", req => {
      if (req.isInterceptResolutionHandled()) return;
      const type = req.resourceType();
      if (type === "media" || type === "font" || type === "websocket" || type === "eventsource" || type === "manifest" || type === "ping" || type === "texttrack") { void req.abort().catch(() => undefined); return; }
      void this.allowed(req.url()).then(ok => ok ? req.continue() : req.abort("blockedbyclient")).catch(() => undefined);
    });
  }
  private async settle() {
    await Promise.race([this.page.waitForNetworkIdle({ idleTime: 500, timeout: 6000 }).catch(() => undefined), new Promise(r => setTimeout(r, 6500))]);
  }
  async open(raw: string) {
    const url = await safeUrl(raw);
    const res = await this.page.goto(url, { waitUntil: "domcontentloaded" }).catch(e => { throw new Error(/timeout/i.test((e as Error).message) ? "La página tardó demasiado en cargar." : "No se pudo abrir la página."); });
    if (res && res.status() >= 400) { await this.settle(); throw new Error(`La página respondió con error ${res.status()}.`); }
    await this.settle();
  }
  async snapshot(): Promise<PageSnapshot> {
    const s = await this.page.evaluate(SNAPSHOT_JS).catch(() => null) as RawSnap | null;
    if (!s) return { url: this.page.url(), title: "", text: "", elements: [] };
    return { url: s.url, title: s.title.slice(0, 200), text: s.text, elements: s.elements.map(e => ({ ref: e.ref, tag: e.tag, role: e.role, name: e.name, ...(e.type ? { type: e.type } : {}), ...(e.href ? { href: e.href } : {}), ...(e.pw || isSensitiveField({ type: e.type, name: e.name }) ? { sensitive: true } : {}) })) };
  }
  async screenshot(highlightRef?: number): Promise<string | null> {
    const p = this.page;
    if (highlightRef) await p.evaluate(markJs(highlightRef, true)).catch(() => undefined);
    try { return await p.screenshot({ type: "jpeg", quality: 55, encoding: "base64", captureBeyondViewport: false }) as string; }
    catch { return null; }
    finally { if (highlightRef) await p.evaluate(markJs(highlightRef, false)).catch(() => undefined); }
  }
  private async element(ref: number) {
    const h = await this.page.$(`[data-mon-ref="${ref}"]`);
    if (!h) throw new Error("Ese elemento ya no está en la página.");
    return h;
  }
  async click(ref: number) {
    const h = await this.element(ref);
    await h.evaluate(el => { const e = el as unknown as DomEl; e.removeAttribute("target"); e.scrollIntoView({ block: "center", inline: "center" }); });
    const box = await h.boundingBox();
    if (box) await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { delay: 40 });
    else await h.click();
    await this.settle();
  }
  async type(ref: number, text: string, enter: boolean) {
    const h = await this.element(ref);
    const bad = await h.evaluate(el => { const e = el as unknown as DomEl; return e.type === "password" || (e.getAttribute("autocomplete") ?? "").includes("cc-"); });
    if (bad) throw new Error("No escribo contraseñas ni datos de pago.");
    await h.evaluate(el => (el as unknown as DomEl).scrollIntoView({ block: "center" }));
    await h.click({ count: 3 }).catch(() => undefined);
    await h.evaluate(el => { const e = el as unknown as DomEl; if ("value" in e) e.value = ""; });
    await h.type(text, { delay: 15 });
    if (enter) { await this.page.keyboard.press("Enter"); }
    await this.settle();
  }
  async press(key: string) { await this.page.keyboard.press(key as Parameters<Page["keyboard"]["press"]>[0]); await this.settle(); }
  async scroll(dir: "bajar" | "subir") { await this.page.evaluate(`window.scrollBy({ top: ${dir === "bajar" ? 1 : -1} * innerHeight * 0.8 })`); await new Promise(r => setTimeout(r, 350)); }
  async back() { await this.page.goBack({ waitUntil: "domcontentloaded" }).catch(() => undefined); await this.settle(); }
  async close() {
    if (this.closed) return; this.closed = true;
    try { await this.ctx.close(); } catch { /* ya cerrado */ } finally { release(); }
  }
}

/** Conecta Chromium al agente. Se llama una vez al cargar api/browse.ts. */
export function registerChrome() { setChromeLauncher(() => ChromeDriver.create()); }
