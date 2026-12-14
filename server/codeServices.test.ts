import { describe, expect, it } from "vitest";
import { MONBASE_SDK, codeServicesNote, wantsGithubPush } from "./codeServices.js";

const fb = { apiKey: "AIza" + "x".repeat(35), authDomain: "mi-app.firebaseapp.com", projectId: "mi-app", storageBucket: "mi-app.firebasestorage.app", messagingSenderId: "123", appId: "1:123:web:abc" };

describe("codeServicesNote", () => {
  it("sin servicios: localStorage y sugiere conectar MonBase o Firebase", () => {
    const t = codeServicesNote({ connected: [] });
    expect(t).toContain("No tiene MonBase ni Firebase conectados");
    expect(t).not.toContain(MONBASE_SDK);
  });
  it("con MonBase: da el script, el id del proyecto y la API", () => {
    const t = codeServicesNote({ connected: ["monbase"], monbase: [{ id: "juego1", name: "Mi juego", domains: ["https://juego.vercel.app"] }] });
    expect(t).toContain(MONBASE_SDK);
    expect(t).toContain("«juego1» (Mi juego");
    expect(t).toContain("mb.ranking(");
    expect(t).toContain("usa MonBase");
    expect(t).toMatch(/mbk_.*jamás van en el código/);
  });
  it("con Firebase: pone la configuración real y el SDK por CDN", () => {
    const t = codeServicesNote({ connected: ["firebase"], firebase: fb });
    expect(t).toContain('"projectId":"mi-app"');
    expect(t).toContain("gstatic.com/firebasejs/");
    expect(t).toContain("firestore.rules");
  });
  it("con los dos: usa el que la persona nombre", () => {
    const t = codeServicesNote({ connected: ["monbase", "firebase", "github"], monbase: [], firebase: fb, githubRepo: { repo: "ana/app", branch: "main" } });
    expect(t).toContain("usa el que la persona nombre");
    expect(t).toContain("vinculado a ana/app (rama main)");
    expect(t).toContain("«Subir a GitHub»");
  });
  it("Firebase conectado pero sin configuración legible no se ofrece", () => {
    expect(codeServicesNote({ connected: ["firebase"] })).not.toContain("gstatic");
  });
  it("otros conectores aparecen como del chat", () => {
    expect(codeServicesNote({ connected: ["todoist"] })).toContain("Otros conectores suyos (los usa Mon IA en el chat): todoist");
  });
});

describe("wantsGithubPush", () => {
  it.each([
    ["Haz un juego de la serpiente y súbelo a GitHub", true],
    ["sube los cambios al repo", true],
    ["haz commit de esto", true],
    ["git push", true],
    ["Publícalo en mi repositorio", true],
    ["Crea un login con GitHub", false],
    ["Guarda los puntos en MonBase", false],
    ["Arregla el botón", false]
  ])("%s → %s", (text, want) => { expect(wantsGithubPush(text)).toBe(want); });
});
