// Los modelos que «piensan» (Qwen3, DeepSeek-R1) a veces escriben su borrador entre <think> y </think>.
// Este filtro lo quita mientras llega el texto en pedazos, aunque una etiqueta venga partida entre dos pedazos.
const OPEN = "<think>", CLOSE = "</think>";

export function thinkFilter() {
  let buf = ""; let inside = false; let started = false;
  /** Cuántos caracteres del final podrían ser el comienzo de `tag` (para esperar al siguiente pedazo). */
  const partial = (s: string, tag: string) => { for (let n = Math.min(tag.length - 1, s.length); n > 0; n--) if (tag.startsWith(s.slice(-n))) return n; return 0; };
  function push(delta: string): string {
    buf += delta; let out = "";
    for (;;) {
      if (inside) {
        const i = buf.indexOf(CLOSE);
        if (i < 0) { buf = buf.slice(buf.length - partial(buf, CLOSE)); return out; }
        buf = buf.slice(i + CLOSE.length); inside = false;
        if (!started) buf = buf.replace(/^\s+/, "");
        continue;
      }
      const i = buf.indexOf(OPEN);
      if (i >= 0) { out += buf.slice(0, i); buf = buf.slice(i + OPEN.length); inside = true; continue; }
      const keep = partial(buf, OPEN);
      out += buf.slice(0, buf.length - keep); buf = buf.slice(buf.length - keep);
      if (!started) { out = out.replace(/^\s+/, ""); if (out) started = true; }
      return out;
    }
  }
  /** Al terminar: lo que quedó guardado se entrega (salvo si era un borrador sin cerrar). */
  function end(): string { const rest = inside ? "" : buf; buf = ""; return started ? rest : rest.replace(/^\s+/, ""); }
  return { push, end };
}

/** Versión para un texto completo. */
export function stripThink(text: string): string { const f = thinkFilter(); return f.push(text) + f.end(); }
