import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { SECRET_LOCKS_MS, SECRET_MAX_FAILS, normalizeSecret, parseNewSecret, summarize, tryUnlock, verifierHash, type SecretRecord } from "./secrets.js";

const b = (n: number, fill = 1) => Buffer.alloc(n, fill).toString("base64");
const VER = b(32, 7); const WRONG = b(32, 9);
const input = (extra: Record<string, unknown> = {}) => ({ name: "Caja fuerte", salt: b(16), iv: b(12), ct: b(40), verifier: VER, iter: 600_000, ...extra });

describe("Mon Secretos: guardar", () => {
  it("guarda solo lo cifrado y el hash del verificador (nunca el verificador ni la contraseña)", () => {
    const r = parseNewSecret(input({ password: "no debe guardarse", text: "tampoco" }), 1000);
    expect(r.vhash).toBe(createHash("sha256").update(Buffer.alloc(32, 7)).digest("hex"));
    expect(JSON.stringify(r)).not.toContain(VER);
    expect(JSON.stringify(r)).not.toContain("no debe guardarse");
    expect(JSON.stringify(r)).not.toContain("tampoco");
    expect(r).toMatchObject({ name: "Caja fuerte", fails: 0, lockouts: 0, lockUntilMs: 0, createdMs: 1000 });
  });
  it("rechaza datos inválidos", () => {
    expect(() => parseNewSecret(input({ name: "  " }), 0)).toThrow(/nombre/);
    expect(() => parseNewSecret(input({ salt: b(8) }), 0)).toThrow(/sal/);
    expect(() => parseNewSecret(input({ iv: "no es base64!" }), 0)).toThrow(/iv/);
    expect(() => parseNewSecret(input({ verifier: b(16) }), 0)).toThrow(/verificador/);
    expect(() => parseNewSecret(input({ iter: 1000 }), 0)).toThrow(/iteraciones/);
    expect(() => parseNewSecret(input({ ct: "A".repeat(20_000) }), 0)).toThrow(/largo/);
  });
  it("limpia el nombre", () => {
    expect(parseNewSecret(input({ name: "<b>Wi‑Fi</b>\n casa" }), 0).name).toBe("b Wi‑Fi /b casa");
  });
  it("el resumen no incluye lo cifrado ni el hash", () => {
    const s = summarize("abcdefghij", parseNewSecret(input(), 0), 0);
    expect(Object.keys(s).sort()).toEqual(["createdMs", "id", "iter", "lastOpenMs", "lockedForMs", "name", "salt", "triesLeft"]);
  });
});

describe("Mon Secretos: abrir con contraseña", () => {
  const fresh = (): SecretRecord => parseNewSecret(input(), 0);
  it("abre con el verificador correcto y reinicia los fallos", () => {
    const r = tryUnlock({ ...fresh(), fails: 3, lockouts: 2 }, VER, 5000);
    expect(r.ok).toBe(true);
    expect(r.record).toMatchObject({ fails: 0, lockouts: 0, lockUntilMs: 0, lastOpenMs: 5000 });
  });
  it("cuenta los fallos y avisa cuántos intentos quedan", () => {
    const r = tryUnlock(fresh(), WRONG, 0);
    expect(r.ok).toBe(false);
    expect(r.record.fails).toBe(1);
    expect(r.error?.code).toBe("permission-denied");
    expect(r.error?.details).toMatchObject({ triesLeft: SECRET_MAX_FAILS - 1 });
  });
  it("bloquea tras 5 fallos y no compara mientras dura el bloqueo (ni con la contraseña correcta)", () => {
    let rec = fresh();
    for (let i = 0; i < SECRET_MAX_FAILS; i++) rec = tryUnlock(rec, WRONG, 100).record;
    expect(rec.lockUntilMs).toBe(100 + SECRET_LOCKS_MS[0]);
    expect(rec.lockouts).toBe(1);
    const during = tryUnlock(rec, VER, 200);
    expect(during.ok).toBe(false);
    expect(during.error?.code).toBe("resource-exhausted");
    expect(during.record).toBe(rec);
    expect(tryUnlock(rec, VER, 100 + SECRET_LOCKS_MS[0] + 1).ok).toBe(true);
  });
  it("cada bloqueo dura más (y nunca más de 24 h)", () => {
    let rec = fresh(); let t = 0; const locks: number[] = [];
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < SECRET_MAX_FAILS; i++) rec = tryUnlock(rec, WRONG, t).record;
      locks.push(rec.lockUntilMs - t); t = rec.lockUntilMs + 1;
    }
    expect(locks.slice(0, 4)).toEqual(SECRET_LOCKS_MS);
    expect(Math.max(...locks)).toBe(24 * 60 * 60_000);
  });
  it("un verificador mal formado no cuenta como intento", () => {
    const r = tryUnlock(fresh(), "xx", 0);
    expect(r.ok).toBe(false); expect(r.record.fails).toBe(0); expect(r.error?.code).toBe("invalid-argument");
  });
  it("normaliza registros guardados y descarta los incompletos", () => {
    expect(normalizeSecret({ name: "x" })).toBeNull();
    expect(normalizeSecret({ ...fresh(), fails: -3 })?.fails).toBe(0);
    expect(verifierHash(VER)).toHaveLength(64);
  });
});
