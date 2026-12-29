import { describe, expect, it } from "vitest";
import { challengeOf, isLinkValue, linkId, linkUsable } from "./phoneLink.js";
const verifier = "a".repeat(43); const doc = { uid: "u1", challenge: challengeOf(verifier), expiresAtMs: 1000 };
describe("vincular el teléfono", () => {
  it("coincide con el SHA-256 base64url que calcula Android", () => expect(challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"));
  it("solo sirve con su secreto y antes de vencer", () => {
    expect(linkUsable(doc, verifier, 999)).toBe(true); expect(linkUsable(doc, "b".repeat(43), 999)).toBe(false);
    expect(linkUsable(doc, verifier, 1000)).toBe(false); expect(linkUsable(undefined, verifier, 0)).toBe(false); expect(linkUsable({ ...doc, uid: "" }, verifier, 0)).toBe(false);
  });
  it("rechaza valores raros y no guarda el código", () => {
    for (const v of ["", "corto", `${"a".repeat(42)}/`, "a".repeat(44), 5, null]) expect(isLinkValue(v)).toBe(false);
    expect(linkId(verifier)).not.toContain(verifier);
  });
});
