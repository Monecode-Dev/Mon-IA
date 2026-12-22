// Mon Secretos: llamadas al servidor. El cifrado está en secretCrypto.ts (todo pasa en el dispositivo).
import { post } from "./api";
import { deriveKeys, openSecret, sealSecret, type SecretSummary } from "./secretCrypto";
export * from "./secretCrypto";

// ── Servidor ──
export const vault = {
  list: () => post<{ items: SecretSummary[] }>("monSecrets", { op: "list" }),
  async create(name: string, text: string, password: string): Promise<SecretSummary> {
    const sealed = await sealSecret(text, password);
    return (await post<{ item: SecretSummary }>("monSecrets", { op: "create", name, ...sealed })).item;
  },
  async open(item: SecretSummary, password: string): Promise<string> {
    const { key, verifier } = await deriveKeys(password, item.salt, item.iter);
    const r = await post<{ iv: string; ct: string }>("monSecrets", { op: "unlock", id: item.id, verifier });
    return openSecret(key, r.iv, r.ct);
  },
  remove: (id: string) => post<{ ok: true }>("monSecrets", { op: "delete", id })
};
