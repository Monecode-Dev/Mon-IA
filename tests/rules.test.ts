// Pruebas de reglas de Firestore. Necesitan el emulador de Firebase:  npm run test:rules
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, collectionGroup, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, deleteDoc, where } from "firebase/firestore";

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "mon-ia-rules-test",
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
});
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/alice"), { displayName: "Alice", plan: "free" });
    await setDoc(doc(db, "users/alice/chats/c1"), { title: "Hola" });
    await setDoc(doc(db, "users/alice/chats/c1/messages/m1"), { role: "user", content: "x" });
    await setDoc(doc(db, "users/bob"), { displayName: "Bob" });
  });
});
const alice = () => env.authenticatedContext("alice").firestore();
const admin = () => env.authenticatedContext("root", { admin: true }).firestore();

describe("usuarios", () => {
  it("lee solo su propio perfil", async () => {
    await assertSucceeds(getDoc(doc(alice(), "users/alice")));
    await assertFails(getDoc(doc(alice(), "users/bob")));
  });
  it("no puede cambiar su plan, rol ni suspensión", async () => {
    await assertFails(updateDoc(doc(alice(), "users/alice"), { plan: "max" }));
    await assertFails(updateDoc(doc(alice(), "users/alice"), { admin: true }));
    await assertFails(updateDoc(doc(alice(), "users/alice"), { planExpiresAt: new Date(2099, 1, 1) }));
    await assertFails(updateDoc(doc(alice(), "users/alice"), { suspended: false }));
  });
  it("sí puede cambiar nombre visible", async () => {
    await assertSucceeds(updateDoc(doc(alice(), "users/alice"), { displayName: "Alicia" }));
  });
  it("no puede crear su perfil con plan de pago", async () => {
    const carol = env.authenticatedContext("carol").firestore();
    await assertFails(setDoc(doc(carol, "users/carol"), { displayName: "C", createdAt: serverTimestamp(), plan: "max" }));
    await assertSucceeds(setDoc(doc(carol, "users/carol"), { displayName: "C", createdAt: serverTimestamp() }));
  });
});

describe("chats", () => {
  it("el dueño lee y renombra; nadie más", async () => {
    await assertSucceeds(getDoc(doc(alice(), "users/alice/chats/c1")));
    await assertSucceeds(updateDoc(doc(alice(), "users/alice/chats/c1"), { title: "Nuevo" }));
    const bob = env.authenticatedContext("bob").firestore();
    await assertFails(getDoc(doc(bob, "users/alice/chats/c1")));
    await assertFails(getDoc(doc(bob, "users/alice/chats/c1/messages/m1")));
  });
  it("el cliente no puede escribir mensajes ni borrar chats directamente", async () => {
    await assertFails(setDoc(doc(alice(), "users/alice/chats/c1/messages/m2"), { role: "assistant", content: "x" }));
    await assertFails(deleteDoc(doc(alice(), "users/alice/chats/c1")));
    await assertFails(updateDoc(doc(alice(), "users/alice/chats/c1"), { title: "" }));
  });
});

describe("administración y pagos", () => {
  it("proveedores y configuración: solo admin", async () => {
    await assertFails(getDoc(doc(alice(), "aiProviders/groq")));
    await assertFails(setDoc(doc(alice(), "config/modelMap"), { routes: {} }));
    await assertSucceeds(setDoc(doc(admin(), "aiProviders/groq"), { enabled: false }));
  });
  it("contadores de uso no son escribibles por usuarios", async () => {
    await assertFails(setDoc(doc(alice(), "userUsage/alice_d20261205"), { messages: 0 }));
  });
  it("solicitud de pago manual: monto y plan coherentes, siempre pendiente", async () => {
    const base = { uid: "alice", requestedPlan: "pro", amountQ: 12, status: "pending", createdAt: serverTimestamp(), paymentReference: "ref" };
    await assertSucceeds(setDoc(doc(alice(), "manualPaymentRequests/p1"), base));
    await assertFails(setDoc(doc(alice(), "manualPaymentRequests/p2"), { ...base, amountQ: 1 }));
    await assertFails(setDoc(doc(alice(), "manualPaymentRequests/p3"), { ...base, status: "confirmed" }));
    await assertFails(setDoc(doc(alice(), "manualPaymentRequests/p4"), { ...base, uid: "bob" }));
    await assertFails(updateDoc(doc(alice(), "manualPaymentRequests/p1"), { status: "confirmed" }));
  });
  it("códigos promocionales: ilegibles para usuarios", async () => {
    await assertFails(getDoc(doc(alice(), "promotionalCodes/ABC")));
  });
});

describe("catálogo de juegos", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), "games/pub"), { title: "Publicado", published: true });
      await setDoc(doc(ctx.firestore(), "games/draft"), { title: "Borrador", published: false });
    });
  });
  it("cualquiera lee los publicados; los borradores solo el admin", async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, "games/pub")));
    await assertFails(getDoc(doc(anon, "games/draft")));
    await assertFails(getDoc(doc(alice(), "games/draft")));
    await assertSucceeds(getDoc(doc(admin(), "games/draft")));
  });
  it("solo el admin escribe, y con datos válidos", async () => {
    await assertFails(setDoc(doc(alice(), "games/x"), { title: "Mío", published: true }));
    await assertSucceeds(setDoc(doc(admin(), "games/x"), { title: "Nuevo", published: true, playUrl: "https://ejemplo.com" }));
    await assertFails(setDoc(doc(admin(), "games/y"), { title: "Malo", published: true, playUrl: "javascript:alert(1)" }));
    await assertFails(setDoc(doc(admin(), "games/z"), { title: "", published: true }));
  });
});

describe("modo operador y sin límite", () => {
  it("solo el admin ve las conversaciones de todos (consulta de grupo)", async () => {
    await assertSucceeds(getDocs(query(collectionGroup(admin(), "chats"), limit(10))));
    await assertFails(getDocs(query(collectionGroup(alice(), "chats"), limit(10))));
  });
  it("el usuario no puede quitar el control al operador ni darse «sin límite»", async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), "users/alice/chats/c1"), { title: "Hola", takeover: { by: "root", sinceMs: 1, heartbeatMs: 1 } });
    });
    await assertFails(updateDoc(doc(alice(), "users/alice/chats/c1"), { takeover: null }));
    await assertFails(updateDoc(doc(alice(), "users/alice"), { unlimited: true }));
  });
});

describe("enciclopedia y Mon Pics", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, "knowledge/mone"), { name: "Mone", status: "canon" });
      await setDoc(doc(db, "knowledge/mone/versions/v000001"), { version: 1 });
      await setDoc(doc(db, "knowledgePrivate/mone"), { adminNotes: "secreto" });
      await setDoc(doc(db, "knowledgeImages/img1"), { entryId: "mone", data: "data:image/jpeg;base64,AA" });
      await setDoc(doc(db, "knowledgeProposals/p1"), { by: "alice", status: "pending" });
      await setDoc(doc(db, "knowledgeProposals/p2"), { by: "bob", status: "pending" });
      await setDoc(doc(db, "users/alice/pics/x1"), { prompt: "gato" });
    });
  });
  it("un usuario no puede leer ni cambiar el canon, las notas privadas ni las imágenes", async () => {
    await assertFails(getDoc(doc(alice(), "knowledge/mone")));
    await assertFails(setDoc(doc(alice(), "knowledge/mone"), { name: "Hackeado", status: "canon" }));
    await assertFails(setDoc(doc(alice(), "knowledge/nuevo"), { name: "Inventado" }));
    await assertFails(getDoc(doc(alice(), "knowledgePrivate/mone")));
    await assertFails(getDoc(doc(alice(), "knowledgeImages/img1")));
    await assertFails(getDoc(doc(alice(), "knowledge/mone/versions/v000001")));
  });
  it("ni siquiera el administrador escribe el canon desde el navegador (solo el servidor)", async () => {
    await assertSucceeds(getDoc(doc(admin(), "knowledge/mone")));
    await assertSucceeds(getDoc(doc(admin(), "knowledgePrivate/mone")));
    await assertFails(setDoc(doc(admin(), "knowledge/mone"), { name: "x" }));
    await assertFails(deleteDoc(doc(admin(), "knowledge/mone")));
  });
  it("cada quien ve solo sus propuestas de //learn// y no puede aprobarlas", async () => {
    await assertSucceeds(getDoc(doc(alice(), "knowledgeProposals/p1")));
    await assertFails(getDoc(doc(alice(), "knowledgeProposals/p2")));
    await assertFails(updateDoc(doc(alice(), "knowledgeProposals/p1"), { status: "approved" }));
  });
  it("Mon Pics: ve y borra sus imágenes, no las crea ni ve las de otros", async () => {
    await assertSucceeds(getDoc(doc(alice(), "users/alice/pics/x1")));
    await assertFails(setDoc(doc(alice(), "users/alice/pics/x2"), { prompt: "falso", image: "data:" }));
    await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice/pics/x1")));
    await assertSucceeds(deleteDoc(doc(alice(), "users/alice/pics/x1")));
  });
});

describe("Mon Stickys", () => {
  it("cada quien ve y borra solo sus stickers; nadie los crea desde el navegador", async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), "users/alice/stickers/s1"), { prompt: "gato" }); });
    await assertSucceeds(getDoc(doc(alice(), "users/alice/stickers/s1")));
    await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice/stickers/s1")));
    await assertFails(setDoc(doc(alice(), "users/alice/stickers/s2"), { prompt: "falso" }));
    await assertSucceeds(deleteDoc(doc(alice(), "users/alice/stickers/s1")));
  });
});

describe("Sandbox de IA", () => {
  it("cada quien lee solo sus IA y nadie las escribe desde el navegador", async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), "users/alice/agents/ag1"), { name: "Profe" }); });
    await assertSucceeds(getDoc(doc(alice(), "users/alice/agents/ag1")));
    await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice/agents/ag1")));
    await assertFails(setDoc(doc(alice(), "users/alice/agents/ag2"), { name: "Truco", model: "gemini" }));
  });
});

describe("Mon Code", () => {
  const proj = { name: "Juego", files: { "index.html": "<h1>hola</h1>" }, folders: [], kind: "web", createdAt: new Date(), updatedAt: new Date() };
  it("cada quien crea, lee, guarda y borra solo sus proyectos e historial", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/codeProjects/p1"), proj));
    await assertSucceeds(getDoc(doc(alice(), "users/alice/codeProjects/p1")));
    await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice/codeProjects/p1")));
    await assertFails(setDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice/codeProjects/p2"), proj));
    await assertFails(setDoc(doc(alice(), "users/alice/codeProjects/p3"), { ...proj, plan: "max" }));
    // Enlace con GitHub: solo repo, rama, commit y huellas.
    await assertSucceeds(setDoc(doc(alice(), "users/alice/codeProjects/p4"), { ...proj, github: { repo: "alice/app", branch: "main", sha: "c1", base: { "index.html": "abc" } } }));
    await assertFails(setDoc(doc(alice(), "users/alice/codeProjects/p5"), { ...proj, github: { repo: "alice/app", branch: "main", sha: "c1", base: {}, token: "ghp_x" } }));
    await assertSucceeds(setDoc(doc(alice(), "users/alice/codeProjects/p1/history/h1"), { files: {}, note: "antes", at: new Date() }));
    await assertFails(updateDoc(doc(alice(), "users/alice/codeProjects/p1/history/h1"), { note: "cambiada" }));
    await assertSucceeds(deleteDoc(doc(alice(), "users/alice/codeProjects/p1")));
  });
});

describe("Memoria de proyecto", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), "users/alice/codeProjects/p-memory"), { name: "Proyecto", files: {}, folders: [], kind: "general" });
      await setDoc(doc(ctx.firestore(), "users/alice/codeProjects/p-memory/agentMemory/state"), { items: [{ id: "m1", text: "Usa React en el frontend" }] });
    });
  });
  it("solo puede consultarse mediante las funciones autenticadas del servidor", async () => {
    const ref = doc(alice(), "users/alice/codeProjects/p-memory/agentMemory/state");
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { items: [] }));
    await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice/codeProjects/p-memory/agentMemory/state")));
    await assertFails(getDoc(doc(admin(), "users/alice/codeProjects/p-memory/agentMemory/state")));
  });
});

describe("Apps publicadas", () => {
  it("cualquiera abre una app por su enlace; solo su dueño ve su lista; nadie escribe desde el navegador", async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), "publishedApps/app1"), { owner: "alice", name: "Juego", html: "<h1>x</h1>" }); });
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "publishedApps/app1")));
    await assertSucceeds(getDocs(query(collection(alice(), "publishedApps"), where("owner", "==", "alice"))));
    await assertFails(getDocs(query(collection(env.authenticatedContext("bob").firestore(), "publishedApps"), where("owner", "==", "alice"))));
    await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), "publishedApps")));
    await assertFails(setDoc(doc(alice(), "publishedApps/app2"), { owner: "alice", html: "<script>robar()</script>" }));
    await assertFails(updateDoc(doc(alice(), "publishedApps/app1"), { html: "cambiado" }));
  });
});

describe("Configuración en vivo y claves del panel", () => {
  it("cualquiera lee la configuración pública; solo el admin la cambia; nadie lee las notas", async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), "config/public"), { announcement: { active: true, text: "Hola" } }); });
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "config/public")));
    await assertFails(setDoc(doc(alice(), "config/public"), { maintenance: { active: true } }));
    await assertSucceeds(setDoc(doc(admin(), "config/public"), { maintenance: { active: false } }));
    await assertFails(getDocs(collection(alice(), "config")));
    await assertFails(getDoc(doc(alice(), "config/adminNotes")));
    await assertSucceeds(setDoc(doc(admin(), "config/adminNotes"), { text: "nota" }));
  });
  it("el catálogo público de alias MonLocal es legible por clientes, pero solo el admin puede publicarlo", async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, "config/monLocalCatalog")));
    await assertFails(setDoc(doc(alice(), "config/monLocalCatalog"), { enabled: true, models: {} }));
    await assertSucceeds(setDoc(doc(admin(), "config/monLocalCatalog"), { enabled: true, models: {} }));
  });
  it("las claves de API guardadas en el panel no se leen ni escriben desde ningún navegador", async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), "secrets/providers"), { GEMINI_API_KEY: "x" }); });
    for (const db of [admin(), alice(), env.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, "secrets/providers")));
      await assertFails(setDoc(doc(db, "secrets/providers"), { GEMINI_API_KEY: "y" }));
    }
  });
});
