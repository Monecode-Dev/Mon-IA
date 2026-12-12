import { describe, expect, it } from "vitest";
import { familyUsageUid, normalizeFamilyMemberUids } from "./family.js";

describe("planes familiares", () => {
  it("comparte el contador con el titular mientras la membresía está vigente", () => {
    expect(familyUsageUid("member", "owner", 2000, 1000)).toBe("owner");
    expect(familyUsageUid("member", "owner", 1000, 1000)).toBe("member");
    expect(familyUsageUid("member", undefined, 2000, 1000)).toBe("member");
  });

  it("normaliza hasta tres UID adicionales sin permitir repeticiones ni al titular", () => {
    expect(normalizeFamilyMemberUids("owner", [" first ", "second"])).toEqual(["owner", "first", "second"]);
    for (const invalid of [["owner"], ["same", "same"], ["x", "y", "z", "fourth"], ["bad/id"]]) {
      expect(normalizeFamilyMemberUids("owner", invalid)).toBeNull();
    }
  });
});
