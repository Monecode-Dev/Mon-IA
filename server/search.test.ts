import { describe, expect, it } from "vitest";
import { DEFAULT_SEARCH_MODEL, parseGrounded, parseProviderError, requestSearchFromGemini, SearchProviderError, searchModelCandidates, searchRequest, shouldRetrySearchModel } from "./search.js";

describe("Mon Sources / Mon Pulse search", () => {
  it("defaults to the supported current Gemini search model", () => {
    expect(DEFAULT_SEARCH_MODEL).toBe("gemini-3.8-flash");
    expect(searchModelCandidates("")).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  });

  it("migrates retired 2.x model settings without trying the retired model", () => {
    expect(searchModelCandidates("gemini-2.5-flash")).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
    expect(searchModelCandidates("gemini-2.0-flash")).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  });

  it("keeps a valid administrator-selected primary model and a current fallback", () => {
    expect(searchModelCandidates("gemini-3.8-flash")).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
    expect(searchModelCandidates("custom-flash")).toEqual(["custom-flash", "gemini-3.5-flash-lite"]);
  });

  it("retries with the fallback only for model availability errors", () => {
    expect(shouldRetrySearchModel(404, { code: "NOT_FOUND", message: "Model not found" })).toBe(true);
    expect(shouldRetrySearchModel(400, { code: "INVALID_ARGUMENT", message: "model is not supported" })).toBe(true);
    expect(shouldRetrySearchModel(403, { code: "PERMISSION_DENIED", message: "API key rejected" })).toBe(false);
    expect(shouldRetrySearchModel(429, { code: "RESOURCE_EXHAUSTED", message: "rate limit" })).toBe(false);
  });

  it("extracts a safe provider diagnostic and redacts API-key-shaped strings", () => {
    const e = parseProviderError({ error: { status: "PERMISSION_DENIED", message: "Denied key AIza123456789012345678901234567890" } }, 403);
    expect(e.code).toBe("PERMISSION_DENIED");
    expect(e.message).toContain("[clave oculta]");
    expect(e.message).not.toContain("AIza");
  });

  it("retries the fallback model after a retired/unavailable model response", async () => {
    const urls: string[] = [];
    const fetcher = (async (input: string | URL | Request) => {
      const url = String(input); urls.push(url);
      if (url.includes("gemini-3.8-flash")) return new Response(JSON.stringify({ error: { status: "NOT_FOUND", message: "Model not found" } }), { status: 404 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Novedades recientes" }] }, groundingMetadata: { groundingChunks: [{ web: { uri: "https://example.com/news", title: "Example" } }] } }] }), { status: 200 });
    }) as typeof fetch;
    const result = await requestSearchFromGemini("videojuegos indie", "pulse", "2026-12-15", "test-key", "gemini-3.8-flash", { fetcher });
    expect(urls).toHaveLength(2);
    expect(urls[1]).toContain("gemini-3.5-flash-lite");
    expect(result.text).toBe("Novedades recientes");
  });

  it("does not retry authentication or quota errors with another model", async () => {
    let calls = 0;
    const fetcher = (async () => { calls++; return new Response(JSON.stringify({ error: { status: "PERMISSION_DENIED", message: "API key rejected" } }), { status: 403 }); }) as typeof fetch;
    await expect(requestSearchFromGemini("tema", "pulse", "2026-12-15", "test-key", "gemini-3.8-flash", { fetcher }))
      .rejects.toBeInstanceOf(SearchProviderError);
    expect(calls).toBe(1);
  });

  it("builds a Spanish Google Search request for Pulse", () => {
    const req = searchRequest("videojuegos indie", "pulse", "2026-12-15");
    expect(req.tools).toEqual([{ google_search: {} }]);
    expect(req.contents[0].parts[0].text).toContain("2026-12-15");
    expect(req.contents[0].parts[0].text).toContain("videojuegos indie");
  });

  it("parses text and unique HTTPS grounding sources", () => {
    const result = parseGrounded({ candidates: [{
      content: { parts: [{ text: "Resumen actual" }] },
      groundingMetadata: {
        groundingChunks: [
          { web: { uri: "https://example.com/a", title: "Example" } },
          { web: { uri: "https://example.com/a", title: "Example duplicado" } },
          { web: { uri: "http://unsafe.example", title: "No segura" } }
        ],
        webSearchQueries: ["videojuegos indie"]
      }
    }] });
    expect(result.text).toBe("Resumen actual");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].url).toBe("https://example.com/a");
    expect(result.queries).toEqual(["videojuegos indie"]);
  });
});
