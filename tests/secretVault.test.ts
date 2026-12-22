import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { deriveKeys, detectSecretIntent, fromB64, matchSecret, openSecret, passwordStrength, sealSecret } from "../src/lib/secretCrypto";

describe("Mon Secretos: cifrado en el dispositivo", () => {
  it("cifra y descifra con la contraseña correcta; la incorrecta no abre", async () => {
    const s = await sealSecret("La caja fuerte es 4321 · ñandú", "Correcta#2026", 100_000);
    expect(s.ct).not.toContain("4321");
    const good = await deriveKeys("Correcta#2026", s.salt, s.iter);
    expect(good.verifier).toBe(s.verifier);
    expect(await openSecret(good.key, s.iv, s.ct)).toBe("La caja fuerte es 4321 · ñandú");
    const bad = await deriveKeys("Incorrecta#2026", s.salt, s.iter);
    expect(bad.verifier).not.toBe(s.verifier);
    await expect(openSecret(bad.key, s.iv, s.ct)).rejects.toBeTruthy();
  });
  it("sal e iv nuevos en cada secreto", async () => {
    const a = await sealSecret("igual", "Contraseña1", 100_000); const b = await sealSecret("igual", "Contraseña1", 100_000);
    expect(a.salt).not.toBe(b.salt); expect(a.iv).not.toBe(b.iv); expect(a.ct).not.toBe(b.ct);
    expect(fromB64(a.salt)).toHaveLength(16); expect(fromB64(a.iv)).toHaveLength(12); expect(fromB64(a.verifier)).toHaveLength(32);
  });
  it("el verificador no sirve como llave (sale por otro camino)", async () => {
    const s = await sealSecret("hola", "Contraseña1", 100_000);
    const asKey = await crypto.subtle.importKey("raw", fromB64(s.verifier), "AES-GCM", false, ["decrypt"]);
    await expect(openSecret(asKey, s.iv, s.ct)).rejects.toBeTruthy();
    expect(createHash("sha256").update(fromB64(s.verifier)).digest("hex")).toHaveLength(64);
  });
  it("mide la contraseña", () => {
    expect(passwordStrength("123").score).toBe(0);
    expect(passwordStrength("123456").score).toBe(0);
    expect(passwordStrength("Correcta#2026").score).toBe(3);
  });
});

describe("Mon Secretos: detectar el pedido en el chat", () => {
  it("guardar", () => {
    expect(detectSecretIntent("Guárdame un secreto")).toEqual({ kind: "save", text: "", name: "" });
    expect(detectSecretIntent("¿Me puedes guardar un secreto?")?.kind).toBe("save");
    expect(detectSecretIntent("quiero guardar un secreto llamado Wifi: clave123")).toEqual({ kind: "save", text: "clave123", name: "Wifi" });
    expect(detectSecretIntent("te voy a contar un secreto")?.kind).toBe("save");
  });
  it("abrir", () => {
    expect(detectSecretIntent("dime mi secreto")).toEqual({ kind: "open", hint: "", onlyIfSaved: false });
    expect(detectSecretIntent("¿Cuál es mi secreto del cumpleaños?")).toEqual({ kind: "open", hint: "cumpleanos", onlyIfSaved: false });
    expect(detectSecretIntent("recuérdame el secreto de la caja fuerte")).toEqual({ kind: "open", hint: "caja fuerte", onlyIfSaved: true });
  });
  it("no se mete en conversaciones normales", () => {
    for (const t of ["¿Cómo guardar un secreto en una relación?", "el secreto del éxito es trabajar", "escribe una historia sobre un secreto", "guarda el archivo", "/secreto"])
      expect(detectSecretIntent(t)).toBeNull();
    expect(detectSecretIntent("dime el secreto de la felicidad")?.kind === "open" && (detectSecretIntent("dime el secreto de la felicidad") as { onlyIfSaved: boolean }).onlyIfSaved).toBe(true);
  });
  it("elige el secreto por su nombre", () => {
    const items = [{ name: "Caja fuerte" }, { name: "Cumpleaños de mamá" }];
    expect(matchSecret(items, "del cumpleanos")?.name).toBe("Cumpleaños de mamá");
    expect(matchSecret(items, "felicidad")).toBeNull();
    expect(matchSecret([{ name: "Solo uno" }], "")?.name).toBe("Solo uno");
  });
});
