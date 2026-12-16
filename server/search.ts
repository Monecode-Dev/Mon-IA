// Mon Sources y Mon Pulse: búsqueda web con fuentes verificables usando Google Search grounding de Gemini.
// Los modelos Gemini 2.5 Flash/Pro dejan de ser adecuados para nuevas integraciones;
// se migra automáticamente a modelos vigentes y se conserva un respaldo compatible.

export interface Source { n: number; title: string; url: string; domain: string }
export interface SearchResult { text: string; sources: Source[]; queries: string[] }

export const DEFAULT_SEARCH_MODEL = "gemini-3.8-flash";
export const FALLBACK_SEARCH_MODELS = ["gemini-3.5-flash-lite"] as const;
const LEGACY_SEARCH_MODEL = /^gemini-2\.(?:0|5)-(?:flash|pro)(?:$|-)/i;

/** No permite que una configuración antigua deje Mon Pulse atado a Gemini 2.x. */
export function searchModelCandidates(configured: string): string[] {
  const requested = configured.trim();
  const primary = !requested || LEGACY_SEARCH_MODEL.test(requested) ? DEFAULT_SEARCH_MODEL : requested;
  return [...new Set([primary, ...FALLBACK_SEARCH_MODELS])].slice(0, 2);
}

export interface ProviderError { code: string; message: string }
/** Extrae un diagnóstico acotado del formato de error de Gemini sin exponer secretos. */
export function parseProviderError(payload: unknown, status: number): ProviderError {
  const root = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const err = root.error && typeof root.error === "object" ? root.error as Record<string, unknown> : root;
  const code = String(err.status ?? err.code ?? `HTTP_${status}`).slice(0, 80);
  const message = String(err.message ?? `La API de Gemini respondió HTTP ${status}.`)
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[clave oculta]")
    .replace(/[\r\n\t]+/g, " ").slice(0, 240);
  return { code, message };
}

/** Solo se cambia de modelo cuando el proveedor indica que ese modelo no es válido o no está disponible. */
export function shouldRetrySearchModel(status: number, provider: ProviderError): boolean {
  return (status === 400 || status === 404) && /model|modelo|not found|not supported|unsupported|deprecated|no longer available|no disponible|no encontrado/i.test(`${provider.code} ${provider.message}`);
}

export function searchRequest(question: string, mode: "sources" | "pulse", todayIso: string) {
  const ask = mode === "pulse"
    ? `Hoy es ${todayIso}. Busca las noticias y novedades MÁS RECIENTES (de los últimos días) sobre: ${question}\nResume en español en 4 a 7 puntos cortos, cada uno con su fecha si la sabes. Si no hay novedades recientes, dilo.`
    : `Hoy es ${todayIso}. Investiga en la web y responde en español, con datos concretos y actuales: ${question}`;
  return { contents: [{ role: "user", parts: [{ text: ask }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.3, maxOutputTokens: 1400 } };
}

/** Lee la respuesta de Gemini con grounding y conserva URLs HTTPS únicas. */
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


export class SearchProviderError extends Error {
  constructor(public status: number, public provider: ProviderError) {
    super(provider.message || `La API de búsqueda respondió HTTP ${status}.`);
  }
}
export class SearchNoResultsError extends Error {
  constructor() { super("Google Search no devolvió texto para la búsqueda."); }
}

/** Ejecuta el modelo principal y, solo si el modelo no está disponible, prueba el respaldo. */
export async function requestSearchFromGemini(
  question: string,
  mode: "sources" | "pulse",
  todayIso: string,
  key: string,
  configuredModel: string,
  options: { fetcher?: typeof fetch; onAccepted?: () => void } = {}
): Promise<SearchResult> {
  const fetcher = options.fetcher ?? fetch;
  const models = searchModelCandidates(configuredModel);
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    let response: Response;
    try {
      response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify(searchRequest(question.slice(0, 2000), mode, todayIso))
      });
    } catch (error) {
      throw error;
    }
    if (!response.ok) {
      const provider = parseProviderError(await response.json().catch(() => ({})), response.status);
      if (i < models.length - 1 && shouldRetrySearchModel(response.status, provider)) continue;
      throw new SearchProviderError(response.status, provider);
    }
    options.onAccepted?.();
    const result = parseGrounded(await response.json());
    if (!result.text) throw new SearchNoResultsError();
    return result;
  }
  throw new SearchProviderError(404, { code: "MODEL_NOT_AVAILABLE", message: "Ningún modelo configurado está disponible para Google Search." });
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
