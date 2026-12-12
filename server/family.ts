export function familyUsageUid(uid: string, ownerUid: unknown, expiresAtMs: number | null, nowMs: number): string {
  return typeof ownerUid === "string" && ownerUid.length > 0 && expiresAtMs !== null && expiresAtMs > nowMs ? ownerUid : uid;
}

export function normalizeFamilyMemberUids(ownerUid: string, values: unknown): string[] | null {
  if (!Array.isArray(values) || values.length > 3) return null;
  const members = values.map(value => typeof value === "string" ? value.trim() : "");
  if (members.some(uid => !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) || new Set(members).size !== members.length || members.includes(ownerUid)) return null;
  return [ownerUid, ...members];
}
