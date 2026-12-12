import { describe, expect, it } from "vitest";
import { familyUsageUid, normalizeFamilyMemberInputs, resolveFamilyMemberUids, soloFamilyAssignmentConflict } from "./family.js";

describe("planes familiares", () => {
  it("comparte el contador con el titular mientras la membresía está vigente", () => {
    expect(familyUsageUid("member", "owner", 2000, 1000)).toBe("owner");
    expect(familyUsageUid("member", "owner", 1000, 1000)).toBe("member");
    expect(familyUsageUid("member", undefined, 2000, 1000)).toBe("member");
  });

  it("acepta hasta tres UID o correos y normaliza correos", () => {
    expect(normalizeFamilyMemberInputs("owner", [" first ", "Friend@GMAIL.com"])).toEqual(["owner", "first", "friend@gmail.com"]);
  });

  it("rechaza entradas duplicadas, inválidas, al titular y más de tres integrantes", () => {
    for (const invalid of [["owner"], ["same", "same"], ["Friend@gmail.com", "friend@gmail.com"], ["x", "y", "z", "fourth"], ["bad/id"], ["not-an-email@gmail"]]) {
      expect(normalizeFamilyMemberInputs("owner", invalid)).toBeNull();
    }
  });

  it("resuelve correos a UID y rechaza cuentas duplicadas después de resolver", async () => {
    const resolve = async (email: string) => email === "friend@gmail.com" ? "friend-uid" : null;
    await expect(resolveFamilyMemberUids("owner", [" friend@gmail.com ", "other-uid"], resolve)).resolves.toEqual(["owner", "friend-uid", "other-uid"]);
    await expect(resolveFamilyMemberUids("owner", ["friend@gmail.com", "friend-uid"], resolve)).resolves.toBeNull();
    await expect(resolveFamilyMemberUids("owner", ["missing@gmail.com"], resolve)).resolves.toBeNull();
  });

  it("permite asignar un plan familiar individual sin reemplazar miembros activos", () => {
    expect(soloFamilyAssignmentConflict("owner", "owner", 2000, ["owner"], 1000)).toBeNull();
    expect(soloFamilyAssignmentConflict("owner", "owner", 2000, ["owner", "member"], 1000)).toBe("has-members");
    expect(soloFamilyAssignmentConflict("owner", "owner", 2000, [], 1000)).toBe("has-members");
    expect(soloFamilyAssignmentConflict("member", "owner", 2000, ["owner", "member"], 1000)).toBe("member");
    expect(soloFamilyAssignmentConflict("owner", "owner", 1000, ["owner", "member"], 1000)).toBeNull();
  });
});
