// Memoria corta en cada servidor de qué modelos están pausados.
// Así, cuando un modelo falla, las siguientes personas que llegan al MISMO servidor lo saltan al instante,
// sin gastar lecturas de Firestore ni esperar otra vez los segundos del fallo.

export interface LocalPause { untilMs: number; busy: boolean }

export class LocalPauses {
  private map = new Map<string, LocalPause>();
  constructor(private max = 400) {}
  /** Pausa una ruta hasta untilMs. busy = saturada (vuelve sola); false = mal configurada o no sirve para chat. */
  pause(key: string, untilMs: number, busy: boolean): void {
    if (!(untilMs > 0)) return;
    const prev = this.map.get(key);
    if (prev && prev.untilMs >= untilMs) return;
    this.map.set(key, { untilMs, busy });
    if (this.map.size > this.max) {
      // Se borran primero las pausas vencidas; si aún sobra, las más viejas.
      const now = Date.now();
      for (const [k, v] of this.map) if (v.untilMs <= now) this.map.delete(k);
      while (this.map.size > this.max) { const first = this.map.keys().next().value; if (first === undefined) break; this.map.delete(first); }
    }
  }
  /** Devuelve la pausa vigente, o null si la ruta se puede usar. */
  get(key: string, nowMs: number): LocalPause | null {
    const p = this.map.get(key);
    if (!p) return null;
    if (p.untilMs <= nowMs) { this.map.delete(key); return null; }
    return p;
  }
  clear(key: string): void { this.map.delete(key); }
  clearAll(): void { this.map.clear(); }
  get size(): number { return this.map.size; }
}

export const routeKey = (providerId: string, modelId: string) => `${providerId}/${modelId}`;

/** 413 = el pedido es muy largo para ESE modelo (no es culpa de la configuración): se salta sin pausarlo para los demás. */
export function isTooLarge(status: number): boolean { return status === 413; }
