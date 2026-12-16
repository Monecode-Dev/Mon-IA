import { describe, expect, it } from "vitest";
import { BUILT_IN_PROMOS, CAMPAIGN_END_MS, builtInPromo, cleanPromoCode } from "./promos.js";

describe("códigos de campaña", () => {
  it("MONPRO7 da 7 días de Pro y CODING 3 días de Coding", () => {
    expect(builtInPromo("MONPRO7")).toMatchObject({ plan: "pro", days: 7 });
    expect(builtInPromo("CODING")).toMatchObject({ plan: "coding", days: 3 });
    expect(builtInPromo("OTRO")).toBeNull();
    expect(builtInPromo("toString")).toBeNull();
  });
  it("vencen al final del 31 de marzo de 2027 en Guatemala", () => {
    expect(new Date(CAMPAIGN_END_MS).toISOString()).toBe("2027-04-01T05:59:59.000Z");
    for (const p of Object.values(BUILT_IN_PROMOS)) expect(p.expiresAtMs).toBe(CAMPAIGN_END_MS);
  });
  it("limpia lo que escribe la persona", () => {
    expect(cleanPromoCode(" coding ")).toBe("CODING");
    expect(cleanPromoCode("mon pro7")).toBe("MONPRO7");
    expect(cleanPromoCode(42)).toBe("");
  });
});
