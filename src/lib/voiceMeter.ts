// ¿En esta grabación habló alguien? El silencio no se manda a transcribir: el modelo inventa palabras cuando no oye nada.
const NEED_MS = 180;
export class VoiceMeter {
  private floor = 0.01; private voiced = 0; private measured = 0; private last = 0; private alive = false;
  /** @param rms volumen medio de este instante (0 a 1) @param now milisegundos */
  add(rms: number, now: number) {
    const dt = this.last ? Math.min(100, Math.max(0, now - this.last)) : 0; this.last = now; this.measured += dt;
    if (rms > 0) this.alive = true;
    if (rms > Math.max(0.012, this.floor * 2.2)) this.voiced += dt;
    // El ruido de fondo se aprende: baja rápido, sube despacio.
    this.floor = Math.min(0.05, rms < this.floor ? this.floor * 0.8 + rms * 0.2 : this.floor * 0.995 + rms * 0.005);
  }
  /** true = habló; false = solo silencio o ruido; null = no se pudo medir (en segundo plano), así que no se descarta nada. */
  spoke(recordedMs: number): boolean | null {
    if (this.voiced >= NEED_MS) return true;
    if (!this.alive || this.measured < recordedMs * 0.6) return null;
    return false;
  }
}
