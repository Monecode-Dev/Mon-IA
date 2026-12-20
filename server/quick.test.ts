import { describe, expect, it } from "vitest";
import { isSmallTalk } from "./quick.js";

describe("isSmallTalk", () => {
  it("reconoce saludos, gracias y despedidas", () => {
    for (const t of ["Hola", "hola!!", "Holaaa", "Buenas tardes", "Hola, ¿cómo estás?", "hey mon", "Gracias 😊", "ok", "Adiós", "👋", "jajaja", "Qué tal Mon IA"]) expect(isSmallTalk(t)).toBe(true);
  });
  it("no toca preguntas ni pedidos reales", () => {
    for (const t of ["Hola, hazme una gráfica de ventas", "¿Quién es Zorry?", "hola cómo hago un juego", "Gracias, ahora explícame la fotosíntesis", "no funciona el botón", "", "hola ".repeat(20)]) expect(isSmallTalk(t)).toBe(false);
  });
});
