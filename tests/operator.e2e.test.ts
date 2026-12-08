// Prueba de extremo a extremo del modo operador con multimedia (emulador de Firestore):  npm run test:e2e
import { describe, expect, it } from "vitest";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import * as h from "../server/handlers.js";

const adminReq = (data: unknown) => ({ auth: { uid: "root", token: { admin: true } }, data } as never);
describe("operador con multimedia", () => {
  it("envía texto + adjuntos y la IA ve el aviso en el historial", async () => {
    const db = getFirestore();
    const chat = db.doc("users/alice/chats/chatAbc12345");
    await chat.set({ title: "Hola", model: "Mon-5.5" });
    await chat.collection("messages").add({ role: "user", content: "hola", createdAt: Timestamp.now() });
    await expect(h.adminReply(adminReq({ uid: "alice", chatId: "chatAbc12345", text: "x" }))).rejects.toThrow(/toma el control/);
    await h.adminTakeover(adminReq({ uid: "alice", chatId: "chatAbc12345", action: "start" }));
    const poll = "```mon-poll\n{\"question\":\"¿Sí?\",\"options\":[\"a\",\"b\"]}\n```";
    await h.adminReply(adminReq({ uid: "alice", chatId: "chatAbc12345", text: poll, attachments: [
      { name: "foto.jpg", url: "data:image/jpeg;base64,/9j/AA==", type: "image/jpeg", size: 4 },
      { name: "doc.pdf", url: "https://firebasestorage.googleapis.com/v0/b/x/o/doc.pdf?alt=media&token=1", type: "application/pdf", size: 1000 }] }));
    await h.adminReply(adminReq({ uid: "alice", chatId: "chatAbc12345", attachments: [{ name: "a.mp3", url: "https://x.com/a.mp3", type: "audio/mpeg", size: 1 }] }));
    await expect(h.adminReply(adminReq({ uid: "alice", chatId: "chatAbc12345", attachments: [{ name: "x.html", url: "data:text/html;base64,PGI+" }] }))).rejects.toThrow();
    await expect(h.adminReply(adminReq({ uid: "alice", chatId: "chatAbc12345", text: "" }))).rejects.toThrow(/vacío/);
    await expect(h.adminReply({ auth: { uid: "alice", token: {} }, data: { uid: "alice", chatId: "chatAbc12345", text: "hack" } } as never)).rejects.toThrow(/administrador/);
    const msgs = (await chat.collection("messages").orderBy("createdAt").get()).docs.map(d => d.data());
    expect(msgs).toHaveLength(3);
    expect(msgs[1]).toMatchObject({ role: "assistant", human: true, content: poll });
    expect(msgs[1].attachments.map((a: { kind: string }) => a.kind)).toEqual(["image", "file"]);
    expect(msgs[2].attachments[0].kind).toBe("audio");
    // usuario manda foto mientras lo atiende el equipo: no gasta IA
    const r = await h.chat({ auth: { uid: "alice", token: { firebase: { sign_in_provider: "google.com" } } }, data: { chatId: "chatAbc12345", text: "mira", image: "data:image/jpeg;base64,/9j/AA==", model: "Mon-5.5" } } as never) as { pending?: boolean };
    expect(r.pending).toBe(true);
    await h.deleteChat({ auth: { uid: "alice", token: {} }, data: { chatId: "../x" } } as never).then(() => { throw new Error("debía fallar"); }, e => expect(String(e)).toMatch(/inválida/));
  });
});
