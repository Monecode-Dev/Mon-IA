import { describe, expect, it } from "vitest";
import { allowedEndpoint, newVapidKeys, sendEmptyPush, vapidAuth, verifyVapid } from "./push.js";
import { normalizeNotes, normalizeStudy, parseJsonObject } from "./handlers.js";

describe("avisos al teléfono", () => {
  it("firma VAPID válida y clave pública de 65 bytes", () => {
    const k = newVapidKeys();
    expect(Buffer.from(k.publicKey.replace(/-/g, "+").replace(/_/g, "/"), "base64").length).toBe(65);
    expect(verifyVapid(vapidAuth("https://fcm.googleapis.com/fcm/send/x", k, Date.now()), k)).toBe(true);
  });
  it("solo servidores de avisos conocidos", () => {
    expect(allowedEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(allowedEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(allowedEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(allowedEndpoint("http://fcm.googleapis.com/x")).toBe(false);
  });
  it("410 = suscripción vencida", async () => {
    const k = newVapidKeys();
    expect(await sendEmptyPush("https://fcm.googleapis.com/x", k, Date.now(), (async () => new Response("", { status: 410 })) as typeof fetch)).toBe("gone");
  });
});

describe("Mon Estudio y Notas", () => {
  it("lee JSON aunque venga con texto alrededor", () => {
    expect(parseJsonObject('Aquí va:\n```json\n{"a":{"b":"}"}}\n```')).toEqual({ a: { b: "}" } });
  });
  it("normaliza el material de estudio", () => {
    const s = normalizeStudy({ title: "Células", summary: "## Resumen", cards: [{ q: "¿Qué es?", a: "Unidad" }, { q: "" }], quiz: [{ q: "P", options: ["a", "b"], answer: 9, why: "x" }], podcast: [{ who: "b", text: "Hola" }] });
    expect(s?.cards.length).toBe(1); expect(s?.quiz[0].answer).toBe(1); expect(s?.podcast[0].who).toBe("B");
  });
  it("normaliza notas", () => {
    expect(normalizeNotes({ summary: "Ok", tasks: ["Llamar", { text: "Enviar", who: "Ana" }] })?.tasks.length).toBe(2);
    expect(normalizeNotes({ title: "x" })).toBeNull();
  });
});
