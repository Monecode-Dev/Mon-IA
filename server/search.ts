// Mon Sources y Mon Pulse: búsqueda web con fuentes verificables usando la búsqueda de Google dentro de Gemini.
// Cuesta: Google cobra las búsquedas que pasan su cuota gratuita. Por eso estas funciones vienen apagadas
// (panel → Plataforma) y tienen un tope diario entre todos.

export interface Source { n: number; title: string; url: string; domain: string }
export interface SearchResult { text: string; sources: Source[]; queries: string[] }

export function searchRequest(question: string, mode: "sources" | "pulse", todayIso: string) {
  const ask = mode === "pulse"
    ? `Hoy es ${todayIso}. Busca las noticias y novedades MÁS RECIENTES (de los últimos días) sobre: ${question}\nResume en español en 4 a 7 puntos cortos, cada uno con su fecha si la sabes. Si no hay novedades recientes, dilo.`
    : `Hoy es ${todayIso}. Investiga en la web y responde en español, con datos concretos y actuales: ${question}`;
  return { contents: [{ role: "user", parts: [{ text: ask }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.3, maxOutputTokens: 1400 } };
}

/** Lee la respuesta de Gemini con «grounding»: el texto y las páginas que usó como fuentes (sin repetir). */
export function parseGrounded(json: unknown): SearchResult {
  const j = (json ?? {}) as { candidates?: { content?: { parts?: { text?: string }[] }; groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: string[] } }[] };
  const c = j.candidates?.[0];
  const text = (c?.content?.parts ?? []).map(p => p.text ?? "").join("").trim();
  const sources: Source[] = []; const seen = new Set<string>();
  for (const ch of c?.groundingMetadata?.groundingChunks ?? []) {
    const url = String(ch.web?.uri ?? "");
    if (!/^https:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    const title = String(ch.web?.title ?? "").replace(/[\r\n<>]/g, " ").trim().slice(0, 120);
    sources.push({ n: sources.length + 1, title: title || "Fuente", url: url.slice(0, 1500), domain: title.includes(".") && !title.includes(" ") ? title : "" });
    if (sources.length >= 8) break;
  }
  return { text: text.slice(0, 8000), sources, queries: (c?.groundingMetadata?.webSearchQueries ?? []).map(q => String(q).slice(0, 120)).slice(0, 5) };
}

/** Lo que recibe el modelo Mon que responde: los hallazgos con sus fuentes numeradas. */
export function sourcesContext(r: SearchResult): string {
  if (!r.text) return "";
  return `## Mon Sources: resultados de una búsqueda web hecha ahora
${r.text}

Fuentes (numeradas):
${r.sources.map(s => `[${s.n}] ${s.title} — ${s.url}`).join("\n") || "(la búsqueda no devolvió páginas)"}

Responde con estos datos y CITA cada dato con su número entre corchetes, por ejemplo [1] o [2]. No inventes fuentes ni números que no estén aquí.
Si los resultados no alcanzan para responder bien, dilo. La lista de fuentes la muestra Mon IA debajo de tu respuesta: no la repitas al final.`;
}
