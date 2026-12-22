// Mon Code ↔ GitHub con la API de GitHub simulada.
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRANCH_RE, GithubError, blobToContent, commitFiles, createRepo, diffFiles, emptyRepoNamed, isTextPath, listRepos, openRepo, safeRepoPath } from "./githubCode.js";

afterEach(() => vi.unstubAllGlobals());
type Call = { method: string; path: string; body?: Record<string, unknown>; auth: string };
/** GitHub falso: rutas → respuesta (función o JSON). */
function fakeGithub(routes: Record<string, unknown | ((c: Call) => unknown)>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const c: Call = { method: init.method ?? "GET", path: url.replace("https://api.github.com", ""), body: init.body ? JSON.parse(String(init.body)) : undefined, auth: (init.headers as Record<string, string>).Authorization };
    calls.push(c);
    const key = `${c.method} ${c.path.split("?")[0]}`;
    const h = routes[key];
    if (h === undefined) return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    const out = typeof h === "function" ? (h as (c: Call) => unknown)(c) : h;
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200 });
  }));
  return calls;
}
const b64 = (s: string) => Buffer.from(s).toString("base64");

describe("rutas y nombres", () => {
  it("rechaza rutas peligrosas", () => {
    expect(safeRepoPath("src/app.js")).toBe("src/app.js");
    for (const bad of ["../x", "/etc/passwd", "a/../b", ".git/config", "a//b", "", "a\u0000b"]) expect(safeRepoPath(bad)).toBeNull();
    expect(BRANCH_RE.test("feature/login")).toBe(true);
    for (const bad of ["../x", "a..b", "a b", "x/", "-x", "a@{1}", ".oculta", "a/.b", "x.lock"]) expect(BRANCH_RE.test(bad)).toBe(false);
  });
  it("solo abre archivos de texto", () => {
    expect(isTextPath("index.html")).toBe(true);
    expect(isTextPath("logo.png")).toBe(false);
    expect(isTextPath("node_modules/x/index.js")).toBe(false);
    expect(isTextPath("package-lock.json")).toBe(true);
  });
  it("calcula qué cambió", () => {
    expect(diffFiles({ a: "1", b: "2" }, { a: "1", b: "3", c: "4" })).toEqual({ upserts: { b: "3", c: "4" }, deletes: [] });
    expect(diffFiles({ a: "1", b: "2" }, { a: "1" }).deletes).toEqual(["b"]);
  });
});

describe("abrir y listar", () => {
  it("lista repositorios con el token en la cabecera", async () => {
    const calls = fakeGithub({ "GET /user/repos": [{ full_name: "ana/app", private: true, default_branch: "main", permissions: { push: true } }, { full_name: "mal nombre" }] });
    expect(await listRepos("tok")).toEqual([expect.objectContaining({ full: "ana/app", private: true, canPush: true })]);
    expect(calls[0].auth).toBe("Bearer tok");
  });
  it("trae los textos y también los binarios pequeños tal cual; deja fuera los enormes", async () => {
    fakeGithub({
      "GET /repos/ana/app": { default_branch: "main", size: 10 },
      "GET /repos/ana/app/commits/main": { sha: "c1" },
      "GET /repos/ana/app/git/trees/c1": { tree: [
        { path: "index.html", type: "blob", sha: "b1", size: 20 }, { path: "img/logo.png", type: "blob", sha: "b2", size: 900 },
        { path: "big.txt", type: "blob", sha: "b3", size: 900_000 }, { path: "src", type: "tree", sha: "t1" }, { path: "raro.txt", type: "blob", sha: "b4", size: 10 }
      ] },
      "GET /repos/ana/app/git/blobs/b1": { content: b64("<h1>Hola</h1>") },
      "GET /repos/ana/app/git/blobs/b2": { content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1]).toString("base64") },
      "GET /repos/ana/app/git/blobs/b4": { content: Buffer.from([0, 1, 2]).toString("base64") }
    });
    const r = await openRepo("tok", "ana/app");
    expect(r).toMatchObject({ repo: "ana/app", branch: "main", sha: "c1" });
    expect(r.files["index.html"]).toBe("<h1>Hola</h1>");
    expect(r.files["img/logo.png"]).toBe(`data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1]).toString("base64")}`);
    expect(r.files["raro.txt"]).toBe(`data:application/octet-stream;base64,${Buffer.from([0, 1, 2]).toString("base64")}`);
    expect(r.skipped).toEqual(["big.txt"]);
  });
  it("un repositorio vacío se abre sin archivos", async () => {
    fakeGithub({ "GET /repos/ana/nuevo": { default_branch: "main", size: 0 }, "GET /repos/ana/nuevo/commits/main": new Response("{}", { status: 409 }) });
    expect(await openRepo("tok", "ana/nuevo")).toMatchObject({ files: {}, sha: "" });
  });
});

describe("guardar (commit)", () => {
  const base = {
    "GET /repos/ana/app/git/ref/heads/main": { object: { sha: "c1" } },
    "GET /repos/ana/app/git/commits/c1": { tree: { sha: "t1" } },
    "POST /repos/ana/app/git/trees": { sha: "t2" },
    "POST /repos/ana/app/git/commits": { sha: "c2" },
    "PATCH /repos/ana/app/git/refs/heads/main": { object: { sha: "c2" } }
  };
  it("hace un commit con los cambios y borra lo eliminado", async () => {
    const calls = fakeGithub(base);
    const r = await commitFiles("tok", "ana/app", "main", "Arreglo", { "index.html": "<h1>Nuevo</h1>" }, ["viejo.js"], "c1");
    expect(r).toEqual({ sha: "c2", url: "https://github.com/ana/app/commit/c2", branch: "main" });
    const tree = calls.find(c => c.path === "/repos/ana/app/git/trees")!.body!;
    expect(tree.base_tree).toBe("t1");
    expect(tree.tree).toEqual([{ path: "index.html", mode: "100644", type: "blob", content: "<h1>Nuevo</h1>" }, { path: "viejo.js", mode: "100644", type: "blob", sha: null }]);
    expect(calls.find(c => c.method === "PATCH")!.body).toEqual({ sha: "c2", force: false });
  });
  it("los binarios se suben con sus bytes originales y los textos con CRLF y acentos intactos", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255]);
    const calls = fakeGithub({ ...base, "POST /repos/ana/app/git/blobs": { sha: "blob-png" } });
    await commitFiles("tok", "ana/app", "main", "Imagen", { "img/a.png": `data:image/png;base64,${png.toString("base64")}`, "léeme.txt": "Hola\r\nNiño\r\n" }, [], "c1");
    expect(calls.find(c => c.path === "/repos/ana/app/git/blobs")!.body).toEqual({ content: png.toString("base64"), encoding: "base64" });
    const tree = calls.find(c => c.path === "/repos/ana/app/git/trees")!.body!.tree as Record<string, unknown>[];
    expect(tree).toEqual([{ path: "img/a.png", mode: "100644", type: "blob", sha: "blob-png" }, { path: "léeme.txt", mode: "100644", type: "blob", content: "Hola\r\nNiño\r\n" }]);
  });
  it("lee textos en Windows-1252 sin romper los acentos", () => {
    expect(blobToContent("a.txt", Buffer.from([0x61, 0xf1, 0x6f]))).toBe("año");
    expect(blobToContent("b.txt", Buffer.from("\uFEFFhola\r\n", "utf8"))).toBe("\uFEFFhola\r\n");
  });
  it("si la rama cambió en GitHub no pisa el trabajo de otro", async () => {
    const calls = fakeGithub(base);
    await expect(commitFiles("tok", "ana/app", "main", "x", { a: "1" }, [], "c0")).rejects.toThrow("cambió en GitHub");
    expect(calls.some(c => c.method !== "GET")).toBe(false);
  });
  it("una rama nueva se crea desde la rama por defecto", async () => {
    const calls = fakeGithub({ ...base, "GET /repos/ana/app": { default_branch: "main" }, "POST /repos/ana/app/git/refs": { ref: "refs/heads/nueva" } });
    const r = await commitFiles("tok", "ana/app", "nueva", "x", { a: "1" }, []);
    expect(r.branch).toBe("nueva");
    expect(calls.find(c => c.path === "/repos/ana/app/git/refs")!.body).toEqual({ ref: "refs/heads/nueva", sha: "c2" });
  });
  it("rechaza rutas inválidas sin llamar a GitHub", async () => {
    const calls = fakeGithub(base);
    await expect(commitFiles("tok", "ana/app", "main", "x", { "../x": "1" }, [])).rejects.toBeInstanceOf(GithubError);
    expect(calls.length).toBe(0);
  });
  it("sin permiso de escritura lo explica", async () => {
    fakeGithub({ ...base, "POST /repos/ana/app/git/trees": new Response(JSON.stringify({ message: "Resource not accessible by personal access token" }), { status: 403 }) });
    await expect(commitFiles("tok", "ana/app", "main", "x", { a: "1" }, [])).rejects.toThrow("no tiene permiso");
  });
});

describe("crear repositorio", () => {
  it("lo crea en la cuenta de la persona", async () => {
    const calls = fakeGithub({ "POST /user/repos": (c: Call) => ({ full_name: `ana/${String(c.body!.name)}`, private: c.body!.private, default_branch: "main" }) });
    expect(await createRepo("tok", "mi-app", true, "Hecha con Mon Code")).toMatchObject({ full: "ana/mi-app", private: true, branch: "main" });
    expect(calls[0].body).toMatchObject({ name: "mi-app", private: true, auto_init: false });
  });
  it("rechaza nombres inválidos y avisa si ya existe", async () => {
    await expect(createRepo("tok", "mi app", true, "")).rejects.toThrow("Nombre inválido");
    fakeGithub({ "POST /user/repos": new Response(JSON.stringify({ message: "Repository creation failed.", errors: [{ message: "name already exists on this account" }] }), { status: 422 }) });
    await expect(createRepo("tok", "mi-app", true, "")).rejects.toThrow("Ya tienes un repositorio con ese nombre");
  });
});

describe("repositorio recién creado (vacío)", () => {
  const empty = new Response(JSON.stringify({ message: "Git Repository is empty." }), { status: 409 });
  it("sube el proyecto aunque GitHub diga que el repositorio está vacío (409)", async () => {
    let created = false;
    const calls = fakeGithub({
      "GET /repos/ana/nuevo/git/ref/heads/main": () => created ? { object: { sha: "c1" } } : empty.clone(),
      "GET /repos/ana/nuevo": { default_branch: "main", size: 0 },
      "PUT /repos/ana/nuevo/contents/index.html": () => { created = true; return { commit: { sha: "c1" } }; },
      "GET /repos/ana/nuevo/git/commits/c1": { tree: { sha: "t1" } },
      "POST /repos/ana/nuevo/git/trees": { sha: "t2" },
      "POST /repos/ana/nuevo/git/commits": { sha: "c2" },
      "PATCH /repos/ana/nuevo/git/refs/heads/main": { object: { sha: "c2" } }
    });
    const r = await commitFiles("tok", "ana/nuevo", "main", "Primer commit", { "index.html": "<h1>Hola</h1>", "app.js": "1" }, []);
    expect(r.sha).toBe("c2");
    expect(calls.find(c => c.method === "PUT")!.body).toMatchObject({ branch: "main", content: b64("<h1>Hola</h1>") });
  });
  it("con un solo archivo devuelve el commit inicial", async () => {
    let created = false;
    fakeGithub({
      "GET /repos/ana/uno/git/ref/heads/main": () => created ? { object: { sha: "c9" } } : empty.clone(),
      "GET /repos/ana/uno": { default_branch: "main", size: 0 },
      "PUT /repos/ana/uno/contents/index.html": () => { created = true; return {}; }
    });
    expect(await commitFiles("tok", "ana/uno", "main", "x", { "index.html": "a" }, [])).toMatchObject({ sha: "c9", branch: "main" });
  });
  it("reconoce un repositorio vacío con ese nombre para reutilizarlo", async () => {
    fakeGithub({ "GET /user": { login: "ana" }, "GET /repos/ana/nuevo": { full_name: "ana/nuevo", default_branch: "main", private: true }, "GET /repos/ana/nuevo/git/ref/heads/main": empty.clone() });
    expect(await emptyRepoNamed("tok", "nuevo")).toMatchObject({ full: "ana/nuevo", branch: "main" });
    fakeGithub({ "GET /user": { login: "ana" }, "GET /repos/ana/app": { full_name: "ana/app", default_branch: "main" }, "GET /repos/ana/app/git/ref/heads/main": { object: { sha: "c1" } } });
    expect(await emptyRepoNamed("tok", "app")).toBeNull();
  });
  it("explica el permiso que falta y cita a GitHub", async () => {
    fakeGithub({ "GET /user/repos": new Response(JSON.stringify({ message: "Resource not accessible by personal access token" }), { status: 403 }) });
    await expect(listRepos("tok")).rejects.toThrow("Resource not accessible");
  });
});
