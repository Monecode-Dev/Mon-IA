import { describe, expect, it } from "vitest";
import { errorDetail } from "./adapters.js";

describe("detalle de errores del proveedor para los registros", () => {
  it("saca el mensaje del JSON y oculta claves y correos", () => {
    expect(errorDetail(JSON.stringify({ error: { message: "Invalid key gsk_abcdefghijklmnop for ana@correo.com" } }))).toBe("Invalid key [clave] for [correo]");
    expect(errorDetail("texto plano\n  con saltos")).toBe("texto plano con saltos");
    expect(errorDetail("x".repeat(500)).length).toBe(220);
  });
});
