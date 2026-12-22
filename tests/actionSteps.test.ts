// «Pasar a tareas»: pasos que se leen de una respuesta.
import { describe, expect, it } from "vitest";
import { extractSteps } from "../src/lib/actionSteps";

describe("pasos de una respuesta", () => {
  it("toma las listas numeradas y limpia el formato", () => {
    const md = "Para empezar:\n\n1. **Define** tu cliente ideal\n2. Haz una [encuesta](https://x.y) a 10 personas\n3. `Calcula` el costo por unidad\n\n- nota suelta";
    expect(extractSteps(md)).toEqual(["Define tu cliente ideal", "Haz una encuesta a 10 personas", "Calcula el costo por unidad"]);
  });
  it("sin lista numerada usa las viñetas, sin código ni repetidos", () => {
    expect(extractSteps("- Llama al proveedor\n- Llama al proveedor\n```\n- no es paso\n```\n- Pide tres cotizaciones")).toEqual(["Llama al proveedor", "Pide tres cotizaciones"]);
  });
  it("de /judge toma solo el siguiente paso", () => {
    const v = "## Calificaciones\n- A: 6/10 — x\n- B: 9/10 — y\n## Veredicto\nBla.\n## Siguiente paso\nEscribe hoy las tres fricciones principales de un usuario.";
    expect(extractSteps(v, 8, true)).toEqual(["Escribe hoy las tres fricciones principales de un usuario."]);
  });
  it("un texto sin pasos no ofrece nada", () => {
    expect(extractSteps("Hola, ¿cómo estás?")).toEqual([]);
  });
});

describe("commitFrom", () => {
  it("quita el «súbelo a GitHub» del pedido", async () => {
    const { commitFrom } = await import("../src/lib/actionSteps");
    expect(commitFrom("haz un juego de la serpiente y súbelo a GitHub")).toBe("Haz un juego de la serpiente");
    expect(commitFrom("Agrega modo oscuro, sube los cambios")).toBe("Agrega modo oscuro");
    expect(commitFrom("súbelo a github")).toBe("");
    expect(commitFrom("Guarda los puntos en MonBase")).toBe("Guarda los puntos en MonBase");
    expect(commitFrom("x".repeat(100)).length).toBeLessThanOrEqual(72);
  });
});
