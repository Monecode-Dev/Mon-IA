// Mon Code: diferencias línea por línea entre dos versiones de un archivo (para «Ver cambios»), y el resumen
// de un trabajo del agente (qué archivos cambió). Pieza pura para poder probarla con Node.

export interface DiffLine { type: "same" | "add" | "del"; text: string; a?: number; b?: number }
export interface DiffHunk { aStart: number; bStart: number; lines: DiffLine[] }

const MAX_CELLS = 6_000_000;
/** Diferencias por líneas (LCS tras quitar el principio y el final iguales). Si el archivo es enorme, muestra todo como reemplazo. */
export function diffLines(a: string, b: string): DiffLine[] {
  const A = a ? a.split("\n") : []; const B = b ? b.split("\n") : [];
  let pre = 0; while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0; while (suf < A.length - pre && suf < B.length - pre && A[A.length - 1 - suf] === B[B.length - 1 - suf]) suf++;
  const a2 = A.slice(pre, A.length - suf); const b2 = B.slice(pre, B.length - suf);
  const out: DiffLine[] = A.slice(0, pre).map((t, i) => ({ type: "same", text: t, a: i + 1, b: i + 1 }));
  let ai = pre, bi = pre;
  if (a2.length * b2.length > MAX_CELLS) {
    for (const t of a2) out.push({ type: "del", text: t, a: ++ai });
    for (const t of b2) out.push({ type: "add", text: t, b: ++bi });
  } else {
    const n = a2.length, m = b2.length; const w = m + 1;
    const dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * w + j] = a2[i] === b2[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a2[i] === b2[j]) { out.push({ type: "same", text: a2[i], a: ++ai, b: ++bi }); i++; j++; }
      else if (i < n && (j >= m || dp[(i + 1) * w + j] >= dp[i * w + j + 1])) { out.push({ type: "del", text: a2[i], a: ++ai }); i++; }
      else { out.push({ type: "add", text: b2[j], b: ++bi }); j++; }
    }
  }
  A.slice(A.length - suf).forEach(t => out.push({ type: "same", text: t, a: ++ai, b: ++bi }));
  return out;
}

/** Bloques de cambios con unas líneas de contexto alrededor (como «git diff»). */
export function diffHunks(a: string, b: string, context = 3): DiffHunk[] {
  const lines = diffLines(a, b); const hunks: DiffHunk[] = [];
  let cur: DiffHunk | null = null; let lastChange = -Infinity;
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k];
    if (l.type !== "same") {
      if (!cur || k - lastChange > context * 2) {
        const from = Math.max(cur ? lastChange + context + 1 : 0, k - context);
        if (cur) cur.lines.push(...lines.slice(lastChange + 1, Math.min(lastChange + 1 + context, k)));
        const first = lines[from];
        cur = { aStart: first.a ?? (first.b ?? 1), bStart: first.b ?? (first.a ?? 1), lines: lines.slice(from, k) };
        hunks.push(cur);
      } else cur.lines.push(...lines.slice(lastChange + 1, k));
      cur.lines.push(l); lastChange = k;
    }
  }
  if (cur) cur.lines.push(...lines.slice(lastChange + 1, lastChange + 1 + context));
  return hunks;
}

export interface FileChange { path: string; kind: "nuevo" | "modificado" | "eliminado"; added: number; removed: number }
/** Qué cambió entre el principio y el final de un trabajo (para el resumen y «Ver cambios»). */
export function jobChanges(before: Record<string, string>, after: Record<string, string>): FileChange[] {
  const out: FileChange[] = [];
  for (const [p, c] of Object.entries(after)) {
    if (before[p] === c) continue;
    if (c.startsWith("data:") || (before[p] ?? "").startsWith("data:")) { out.push({ path: p, kind: p in before ? "modificado" : "nuevo", added: 0, removed: 0 }); continue; }
    const d = diffLines(before[p] ?? "", c);
    out.push({ path: p, kind: p in before ? "modificado" : "nuevo", added: d.filter(l => l.type === "add").length, removed: d.filter(l => l.type === "del").length });
  }
  for (const p of Object.keys(before)) if (!(p in after)) out.push({ path: p, kind: "eliminado", added: 0, removed: before[p].startsWith("data:") ? 0 : before[p].split("\n").length });
  return out.sort((x, y) => x.path.localeCompare(y.path));
}

/** La sección «## Comprobación» (cómo probarlo) de la última respuesta, para el resumen final. */
export function howToTry(notes: string): string[] {
  const sec = /##\s*Comprobaci[oó]n[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i.exec(notes)?.[1] ?? "";
  return sec.split("\n").map(l => l.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim()).filter(l => l.length > 2).slice(0, 4);
}
