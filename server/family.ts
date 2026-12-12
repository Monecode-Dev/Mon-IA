export function familyUsageUid(uid: string, ownerUid: unknown, expiresAtMs: number | null, nowMs: number): string {
  return typeof ownerUid === "string" && ownerUid.length > 0 && expiresAtMs !== null && expiresAtMs > nowMs ? ownerUid : uid;
}

export function soloFamilyAssignmentConflict(
  targetUid: string,
  ownerUid: unknown,
  expiresAtMs: number | null,
  memberUids: unknown,
  nowMs: number
): "member" | "has-members" | null {
  if (typeof ownerUid !== "string" || !ownerUid || expiresAtMs === null || expiresAtMs <= nowMs) return null;
  if (ownerUid !== targetUid) return "member";
  const members = Array.isArray(memberUids) ? memberUids : [targetUid];
  return members.length !== 1 || members[0] !== targetUid ? "has-members" : null;
}

export function normalizeFamilyMemberInputs(ownerUid: string, values: unknown): string[] | null {
  if (!Array.isArray(values) || values.length > 3) return null;
  const members = values.map(value => typeof value === "string" ? value.trim() : "");
  const normalized = members.map(value => {
    if (/^[A-Za-z0-9_-]{1,128}$/.test(value)) return value;
    if (value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return value.toLowerCase();
    return "";
  });
  const distinct = normalized.map(value => value.includes("@") ? value.toLowerCase() : value);
  if (normalized.some(value => !value) || new Set(distinct).size !== distinct.length || normalized.includes(ownerUid)) return null;
  return [ownerUid, ...normalized];
}

export async function resolveFamilyMemberUids(
  ownerUid: string,
  values: unknown,
  resolveEmail: (email: string) => Promise<string | null>
): Promise<string[] | null> {
  const inputs = normalizeFamilyMemberInputs(ownerUid, values);
  if (!inputs) return null;
  const resolved = await Promise.all(inputs.slice(1).map(input => input.includes("@") ? resolveEmail(input) : input));
  const familyUids = [ownerUid];
  for (const member of resolved) {
    if (typeof member !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(member)) return null;
    familyUids.push(member);
  }
  return new Set(familyUids).size === familyUids.length ? familyUids : null;
}
