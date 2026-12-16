/** Modos de trabajo del agente integrado en el chat normal. */
export type WorkMode = "app" | "tools" | "auto";
export interface ActiveProjectContext { id: string; name: string; ownerUid: string }
const MODE_KEY = "mon-work-mode-v1";
const PROJECT_EVENT = "mon-project-context";

export function normalizeWorkMode(value: unknown): WorkMode {
  return value === "tools" || value === "auto" ? value : "app";
}
export function readWorkMode(): WorkMode {
  try { return normalizeWorkMode(localStorage.getItem(MODE_KEY)); } catch { return "app"; }
}
export function saveWorkMode(mode: WorkMode): void {
  try { localStorage.setItem(MODE_KEY, normalizeWorkMode(mode)); } catch { /* almacenamiento opcional */ }
}
export function readActiveProject(expectedOwnerUid?: string): ActiveProjectContext | null {
  try {
    const id = localStorage.getItem("mon-code-current") || "";
    const name = localStorage.getItem("mon-code-current-name") || "Proyecto activo";
    const ownerUid = localStorage.getItem("mon-code-current-owner") || "";
    if (!expectedOwnerUid || !ownerUid || ownerUid !== expectedOwnerUid || !/^[A-Za-z0-9_-]{10,40}$/.test(id)) return null;
    return { id, name: name.slice(0, 60), ownerUid };
  } catch { return null; }
}
export function publishActiveProject(project: { id: string; name: string } | null, ownerUid?: string): void {
  try {
    const detail: ActiveProjectContext | null = project && ownerUid
      ? { id: project.id, name: project.name.slice(0, 60), ownerUid }
      : null;
    if (detail) {
      localStorage.setItem("mon-code-current", detail.id);
      localStorage.setItem("mon-code-current-name", detail.name);
      localStorage.setItem("mon-code-current-owner", detail.ownerUid);
    } else {
      localStorage.removeItem("mon-code-current");
      localStorage.removeItem("mon-code-current-name");
      localStorage.removeItem("mon-code-current-owner");
    }
    window.dispatchEvent(new CustomEvent(PROJECT_EVENT, { detail }));
  } catch { /* el chat puede seguir funcionando sin memoria de proyecto */ }
}
export function subscribeActiveProject(listener: (project: ActiveProjectContext | null) => void): () => void {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (detail && typeof detail === "object") {
      const p = detail as Partial<ActiveProjectContext>;
      if (typeof p.id === "string" && /^[A-Za-z0-9_-]{10,40}$/.test(p.id) && typeof p.ownerUid === "string" && p.ownerUid.length > 0) {
        listener({ id: p.id, name: typeof p.name === "string" ? p.name.slice(0, 60) : "Proyecto activo", ownerUid: p.ownerUid });
        return;
      }
    }
    listener(null);
  };
  window.addEventListener(PROJECT_EVENT, handler);
  return () => window.removeEventListener(PROJECT_EVENT, handler);
}
