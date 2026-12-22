import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MONCOM_URL, MoncomError, describeProjects, listProjects, publishFiles, whoamiMoncom } from "./moncom.js";
import { CONNECTORS, cleanFields, connectorById, likelyConnectors } from "./connectors.js";
import { describeWrite } from "./connectorActions.js";

/** Un Moncom de mentira: guarda archivos por sha1 y crea despliegues. */
function fakeMoncom(token = "mcu_abcdefghijklmnopqrstuvwxyz") {
  const stored = new Map<string, Buffer>(); const calls: string[] = []; let deployed: unknown = null;
  const f = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url); calls.push(`${init.method ?? "GET"} ${u.pathname}`);
    expect(u.origin).toBe(new URL(MONCOM_URL).origin);
    if ((init.headers as Record<string, string>).Authorization !== `Bearer ${token}`) return new Response(JSON.stringify({ error: "Token no válido" }), { status: 401 });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (u.pathname === "/api/me") return json({ email: "ana@example.com" });
    if (u.pathname === "/api/projects") return json({ projects: [{ name: "mi-web", url: `${MONCOM_URL}/s/mi-web/`, production: "dpl1", createdAt: 1 }] });
    if (u.pathname === "/api/files/missing") { const { shas } = JSON.parse(String(init.body)); return json({ missing: shas.filter((s: string) => !stored.has(s)) }); }
    if (u.pathname.startsWith("/api/files/")) {
      const b = Buffer.from(init.body as Uint8Array); const sha = u.pathname.split("/").pop()!;
      if (createHash("sha1").update(b).digest("hex") !== sha) return json({ error: "sha" }, 400);
      stored.set(sha, b); return json({ sha }, 201);
    }
    if (u.pathname === "/api/deployments") {
      const b = JSON.parse(String(init.body)); deployed = b;
      for (const s of Object.values(b.files)) if (!stored.has(s as string)) return json({ error: "Faltan archivos" }, 400);
      return json({ deployment: { id: "dplabc", url: `${MONCOM_URL}/d/dplabc/` } }, 201);
    }
    return json({ error: "no" }, 404);
  }) as unknown as typeof fetch;
  return { f, stored, calls, token, get deployed() { return deployed as { project: string; files: Record<string, string>; target: string } } };
}

describe("Moncom desde Mon IA", () => {
  it("lee la cuenta y los proyectos", async () => {
    const m = fakeMoncom();
    expect(await whoamiMoncom(m.token, m.f)).toBe("ana@example.com");
    const ps = await listProjects(m.token, m.f);
    expect(ps[0].name).toBe("mi-web");
    expect(describeProjects(ps)).toContain("/s/mi-web/");
  });
  it("publica subiendo solo los archivos que faltan", async () => {
    const m = fakeMoncom();
    const r = await publishFiles(m.token, "mi-web", { "index.html": "<h1>Hola</h1>", "css/app.css": "h1{color:red}" }, {}, m.f);
    expect(r.projectUrl).toBe(`${MONCOM_URL}/s/mi-web/`);
    expect(m.stored.size).toBe(2);
    expect(m.deployed.target).toBe("production");
    expect(Object.keys(m.deployed.files).sort()).toEqual(["css/app.css", "index.html"]);
    const before = m.calls.filter(c => c.startsWith("PUT")).length;
    await publishFiles(m.token, "mi-web", { "index.html": "<h1>Hola</h1>" }, {}, m.f);
    expect(m.calls.filter(c => c.startsWith("PUT")).length).toBe(before);
  });
  it("rechaza nombres raros y tokens malos", async () => {
    const m = fakeMoncom();
    await expect(publishFiles(m.token, "Mi Web!", { "index.html": "x" }, {}, m.f)).rejects.toBeInstanceOf(MoncomError);
    await expect(listProjects("mcu_otrotokenquenoesvalido123", m.f)).rejects.toMatchObject({ auth: true });
  });
  it("está en el catálogo de conectores", () => {
    const d = connectorById("moncom")!;
    expect(d.auth).toBe("token");
    expect(cleanFields(d, { token: "mcu_abcdefghijklmnopqrstuvwxyz" }).ok).toBe(true);
    expect(cleanFields(d, { token: "ghp_xxx" }).ok).toBe(false);
    expect(d.actions.find(a => a.id === "publish")?.write).toBe(true);
    expect(likelyConnectors("publica mi página en moncom", ["moncom", "github"])).toContain("moncom");
    expect(describeWrite(d, "publish", { project: "mi-web", html: "<h1>x</h1>" })).toContain("mi-web");
    expect(new Set(CONNECTORS.map(c => c.id)).size).toBe(CONNECTORS.length);
  });
});
