// Vincular la app de Android contra Firestore (emulador):  npm run test:e2e
import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { challengeOf } from "../server/phoneLink.js";
const h = await import("../server/handlers.js");
const req = (data: unknown, uid = "tel1", provider = "google.com") => ({ auth: uid ? { uid, token: { firebase: { sign_in_provider: provider } } } : null, data } as never);
const verifier = "v".repeat(43); const other = "x".repeat(43);
const token = vi.spyOn(getAuth(), "createCustomToken").mockImplementation(async uid => `token-de-${uid}`);
afterEach(() => token.mockClear());
const start = async () => (await h.phoneLinkStart(req({ challenge: challengeOf(verifier) })) as { code: string }).code;

describe("phoneLink", () => {
  it("da la sesión de quien aceptó, una sola vez", async () => {
    const code = await start();
    expect(await h.phoneLinkFinish(req({ code, verifier }, ""))).toEqual({ token: "token-de-tel1" });
    await expect(h.phoneLinkFinish(req({ code, verifier }, ""))).rejects.toThrow(/ya se usó/);
    const saved = await getFirestore().collection("phoneLinks").get(); expect(saved.empty).toBe(true);
  });
  it("con otro secreto no entra y el código queda quemado", async () => {
    const code = await start();
    await expect(h.phoneLinkFinish(req({ code, verifier: other }, ""))).rejects.toThrow(/venció/);
    await expect(h.phoneLinkFinish(req({ code, verifier }, ""))).rejects.toThrow(/venció/);
    expect(token).not.toHaveBeenCalled();
  });
  it("pide cuenta, reto válido y cuenta sin suspender", async () => {
    await expect(h.phoneLinkStart(req({ challenge: challengeOf(verifier) }, ""))).rejects.toThrow();
    await expect(h.phoneLinkStart(req({ challenge: challengeOf(verifier) }, "inv", "anonymous"))).rejects.toThrow(/Inicia sesión/);
    await expect(h.phoneLinkStart(req({ challenge: "<script>" }))).rejects.toThrow(/no es válido/);
    await getFirestore().doc("users/malo").set({ suspended: true });
    await expect(h.phoneLinkStart(req({ challenge: challengeOf(verifier) }, "malo"))).rejects.toThrow(/suspendida/);
  });
});
