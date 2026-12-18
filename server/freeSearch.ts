// Búsqueda web GRATIS para Mon Sources y Mon Pulse: Tavily (1000 créditos al mes) y Exa (10 USD al mes), sin tarjeta.
// Se usan antes que Google Search de Gemini, que puede cobrar. Cada una tiene su cupo mensual y Mon IA se para al 90 %.
import type { SearchResult, Source } from "./search.js";

export type FreeSearchId = "tavily" | "exa";
export class FreeSearchError extends Error {
  constructor(public provider: FreeSearchId, public status: number, message: string) { super(message); }
}

const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, n);
const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** Junta respuesta (si la hay) y extractos numerados en el formato que ya usan Mon Sources y Mon Pulse. */
export function buildResult(answer: string, items: { title: string; url: string; snippet: string; date?: string }[], query: string): SearchResult {
  const sources: Source[] = []; const seen = new Set<string>();
  for (const it of items) {
    if (!/^https:\/\//i.test(it.url) || seen.has(it.url)) continue;
    seen.add(it.url);
    sources.push({ n: sources.length + 1, title: clean(it.title, 120) || "Fuente", url: it.url.slice(0, 1500), domain: domainOf(it.url) });
    if (sources.length >= 8) break;
  }
  const lines = sources.map(s => {
    const it = items.find(x => x.url === s.url)!;
    return `- ${s.title}${it.date ? ` (${it.date.slice(0, 10)})` : ""}: ${clean(it.snippet, 420)} [${s.n}]`;
  });
  const text = [clean(answer, 1500), lines.join("\n")].filter(Boolean).join("\n\n");
  return { text: text.slice(0, 8000), sources, queries: [clean(query, 120)] };
}

export async function tavilySearch(query: string, mode: "sources" | "pulse", key: string, fetcher: typeof fetch = fetch): Promise<SearchResult> {
  const res = await fetcher("https://api.tavily.com/search", {
    method: "POST", signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    // Búsqueda básica = 1 crédito (la avanzada gasta 2). include_answer "basic" no cuesta más.
    body: JSON.stringify({ query: query.slice(0, 400), search_depth: "basic", max_results: 6, include_answer: "basic", ...(mode === "pulse" ? { topic: "news", days: 7 } : {}) })
  });
  if (!res.ok) throw new FreeSearchError("tavily", res.status, `Tavily respondió HTTP ${res.status}.`);
  const j = await res.json() as { answer?: unknown; results?: { title?: unknown; url?: unknown; content?: unknown; published_date?: unknown }[] };
  const r = buildResult(String(j.answer ?? ""), (j.results ?? []).map(x => ({ title: String(x.title ?? ""), url: String(x.url ?? ""), snippet: String(x.content ?? ""), date: x.published_date ? String(x.published_date) : undefined })), query);
  if (!r.text) throw new FreeSearchError("tavily", 200, "Tavily no encontró resultados.");
  return r;
}

export async function exaSearch(query: string, mode: "sources" | "pulse", key: string, nowMs = Date.now(), fetcher: typeof fetch = fetch): Promise<SearchResult> {
  const res = await fetcher("https://api.exa.ai/search", {
    method: "POST", signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({
      query: query.slice(0, 400), type: "auto", numResults: 6, contents: { highlights: { numSentences: 3 } },
      ...(mode === "pulse" ? { category: "news", startPublishedDate: new Date(nowMs - 7 * 86400_000).toISOString() } : {})
    })
  });
  if (!res.ok) throw new FreeSearchError("exa", res.status, `Exa respondió HTTP ${res.status}.`);
  const j = await res.json() as { results?: { title?: unknown; url?: unknown; text?: unknown; highlights?: unknown; publishedDate?: unknown }[] };
  const r = buildResult("", (j.results ?? []).map(x => ({
    title: String(x.title ?? ""), url: String(x.url ?? ""),
    snippet: Array.isArray(x.highlights) && x.highlights.length ? x.highlights.map(String).join(" … ") : String(x.text ?? ""),
    date: x.publishedDate ? String(x.publishedDate) : undefined
  })), query);
  if (!r.text) throw new FreeSearchError("exa", 200, "Exa no encontró resultados.");
  return r;
}

/** ¿Queda cupo este mes? Se para al 90 % del cupo gratis para no llegar nunca al tope. */
export function searchBudgetLeft(perMonth: number, usedThisMonth: number): boolean {
  return perMonth > 0 && usedThisMonth < Math.floor(perMonth * 0.9);
}
