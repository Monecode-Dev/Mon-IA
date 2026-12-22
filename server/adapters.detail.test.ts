import { describe, expect, it } from "vitest";
import { errorDetail } from "./adapters.js";

describe("detalle de errores del proveedor para los registros", () => {
  it("saca el mensaje del JSON y oculta claves y correos", () => {
    expect(errorDetail(JSON.stringify({ error: { message: "Invalid key gsk_abcdefghijklmnop for ana@correo.com" } }))).toBe("Invalid key [clave] for [correo]");
    expect(errorDetail("texto plano\n  con saltos")).toBe("texto plano con saltos");
    expect(errorDetail("x".repeat(500)).length).toBe(220);
  });
});

describe("mensajes para el proveedor", () => {
  it("un mensaje con solo partes de texto se manda como texto simple; con imagen se deja igual", async () => {
    const { wireMessages } = await import("./adapters.js");
    const out = wireMessages([
      { role: "system", content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] },
      { role: "user", content: [{ type: "text", text: "mira" }, { type: "image_url", image_url: { url: "data:image/png;base64,AA" } }] },
      { role: "user", content: "hola" }
    ]);
    expect(out[0].content).toBe("a\n\nb");
    expect(Array.isArray(out[1].content)).toBe(true);
    expect(out[2].content).toBe("hola");
  });
});
