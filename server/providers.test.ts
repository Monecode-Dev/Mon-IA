import { describe, expect, it } from "vitest";
import { defaultProviderDoc, PROVIDER_DEFS, secretNameFor } from "./providers.js";

describe("proveedor Mistral AI", () => {
  it("usa la API compatible con OpenAI y la clave privada del servidor", () => {
    const provider = PROVIDER_DEFS.find(item => item.id === "mistral");
    if (!provider) throw new Error("Falta el proveedor Mistral AI");
    expect(provider).toMatchObject({
      name: "Mistral AI",
      baseUrl: "https://api.mistral.ai/v1"
    });
    expect(secretNameFor("mistral")).toBe("MISTRAL_API_KEY");
    expect(defaultProviderDoc(provider)).toMatchObject({ enabled: false, models: [] });
  });
});
