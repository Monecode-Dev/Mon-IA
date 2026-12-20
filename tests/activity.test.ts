// Avisos de trabajo (como en Claude Duet): trabajos en curso, cómo terminan y qué tipo de aviso dejan.
import { beforeEach, describe, expect, it } from "vitest";
import { asksSomething, elapsed, endJob, getJobs, startJob, syncJobs, titleFor, workingText } from "../src/lib/activity";
import { clearNotifs, getPrefs, importantUnread, setPrefs } from "../src/lib/notify";

const last = () => importantUnread();

describe("trabajos en curso", () => {
  beforeEach(() => { for (const j of [...getJobs()]) endJob(j.id); clearNotifs(); setPrefs({ quietUntil: 0 }); });
  it("empieza, cambia de paso y termina con aviso de «listo»", () => {
    const job = startJob({ kind: "code", title: "Mon Code: un juego", tab: "code", step: "Leyendo tu proyecto" });
    expect(getJobs()).toHaveLength(1);
    job.step("Probando el código");
    expect(getJobs()[0].step).toBe("Probando el código");
    job.done({ title: "Mon Code terminó tu código" });
    expect(getJobs()).toHaveLength(0);
    expect(last()).toBe(1);
  });
  it("un cancelar después de terminar no hace nada (y no duplica)", () => {
    const job = startJob({ kind: "pics", title: "Imagen", tab: "pics" });
    job.needs({ title: "Te necesito" }); job.cancel(); job.done({ title: "otra vez" });
    expect(getJobs()).toHaveLength(0);
    expect(last()).toBe(1);
  });
  it("cancelar sin terminar no deja aviso", () => {
    startJob({ kind: "reply", title: "Tu mensaje" }).cancel();
    expect(getJobs()).toHaveLength(0); expect(last()).toBe(0);
  });
  it("el mismo id no se duplica y conserva cuándo empezó", () => {
    startJob({ id: "a", kind: "reply", title: "Uno", startMs: 1000 });
    startJob({ id: "a", kind: "reply", title: "Uno otra vez", startMs: 5000 });
    expect(getJobs()).toHaveLength(1); expect(getJobs()[0].startMs).toBe(1000);
  });
  it("sincroniza trabajos de otra parte y quita los que ya no están", () => {
    syncJobs("mm-", [{ id: "mm-1", kind: "duet", title: "Kiwi: una lista" }, { id: "mm-2", kind: "duet", title: "Nube: un correo" }]);
    startJob({ id: "otro", kind: "reply", title: "Chat" });
    syncJobs("mm-", [{ id: "mm-2", kind: "duet", title: "Nube: un correo", step: "En cola" }]);
    expect(getJobs().map(j => j.id).sort()).toEqual(["mm-2", "otro"]);
    expect(getJobs().find(j => j.id === "mm-2")?.step).toBe("En cola");
  });
  it("con un tipo apagado igual queda en la campana", () => {
    setPrefs({ done: false });
    startJob({ kind: "pics", title: "Imagen" }).done({ title: "Lista" });
    expect(last()).toBe(1);
    setPrefs({ done: true });
    expect(getPrefs().done).toBe(true);
  });
});

describe("textos", () => {
  it("reconoce cuando la respuesta termina con una pregunta", () => {
    expect(asksSomething("Listo, aquí tienes el plan. ¿Quieres que lo pase a tu calendario?")).toBe(true);
    expect(asksSomething("**¿Lo hago así?**")).toBe(true);
    expect(asksSomething("Aquí tienes la receta.\n\n1. Mezcla\n2. Hornea")).toBe(false);
    expect(asksSomething("```js\nif (a?) b\n```\nYa quedó.")).toBe(false);
  });
  it("título de la pestaña mientras no la miras", () => {
    expect(titleFor("Mon IA", false, 2, 3)).toBe("Mon IA");
    expect(titleFor("Mon IA", true, 1, 0)).toBe("(Trabajando) Mon IA");
    expect(titleFor("(Trabajando) Mon IA", true, 0, 2)).toBe("(2) Mon IA");
    expect(titleFor("Mon IA", true, 0, 12)).toBe("(9+) Mon IA");
  });
  it("tiempo transcurrido y texto del aviso", () => {
    expect(elapsed(0, 42_000)).toBe("42 s");
    expect(elapsed(0, 125_000)).toBe("2 min 5 s");
    expect(workingText({ title: "Mon Code: juego", step: "Probando" })).toBe("Mon Code: juego · Probando");
    expect(workingText({ title: "Igual", step: "Igual" })).toBe("Igual");
  });
});
