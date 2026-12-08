// Pruebas de reglas de Storage (adjuntos del modo operador). Necesitan el emulador:  npm run test:storage-rules
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { getBytes, ref, uploadBytes } from "firebase/storage";

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "mon-ia-rules-test", storage: { rules: readFileSync("storage.rules", "utf8") } });
  await env.withSecurityRulesDisabled(async ctx => {
    await uploadBytes(ref(ctx.storage(), "chat-attachments/alice/c1/foto.png"), new Uint8Array([1, 2, 3]), { contentType: "image/png" });
  });
});
afterAll(async () => { await env.cleanup(); });
const as = (uid: string, admin = false) => env.authenticatedContext(uid, admin ? { admin: true } : {}).storage();
const bytes = new Uint8Array([1, 2, 3, 4]);

describe("adjuntos de conversaciones", () => {
  it("solo el administrador sube adjuntos", async () => {
    await assertSucceeds(uploadBytes(ref(as("root", true), "chat-attachments/alice/c1/doc.pdf"), bytes, { contentType: "application/pdf" }));
    await assertFails(uploadBytes(ref(as("alice"), "chat-attachments/alice/c1/x.png"), bytes, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(env.unauthenticatedContext().storage(), "chat-attachments/alice/c1/x.png"), bytes, { contentType: "image/png" }));
  });
  it("los lee el dueño de la conversación y el administrador, nadie más", async () => {
    await assertSucceeds(getBytes(ref(as("alice"), "chat-attachments/alice/c1/foto.png")));
    await assertSucceeds(getBytes(ref(as("root", true), "chat-attachments/alice/c1/foto.png")));
    await assertFails(getBytes(ref(as("bob"), "chat-attachments/alice/c1/foto.png")));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), "chat-attachments/alice/c1/foto.png")));
  });
  it("las interacciones públicas siguen solo con imagen/audio/video", async () => {
    await assertSucceeds(uploadBytes(ref(as("root", true), "public-interactions/root/r1/a.mp3"), bytes, { contentType: "audio/mpeg" }));
    await assertFails(uploadBytes(ref(as("root", true), "public-interactions/root/r1/a.html"), bytes, { contentType: "text/html" }));
  });
});
