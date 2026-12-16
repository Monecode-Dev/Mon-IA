import { describe, expect, it } from "vitest";
import { parsePointers, stripPointers } from "../src/lib/divePointer";
describe("divePointer", () => {
  it("lee marcas válidas y descarta fuera de rango", () => {
    const t = "Toca aquí [[señalar x=0.42 y=0.31 | Guardar]] y no [[señalar x=2 y=0.1]]";
    expect(parsePointers(t)).toEqual([{ x: 0.42, y: 0.31, label: "Guardar" }]);
  });
  it("quita marcas completas y a medias", () => {
    expect(stripPointers("Hola [[señalar x=0.1 y=0.2 | a]] listo [[señalar x=0.")).toBe("Hola  listo");
  });
});

import { describeAction, parseActions } from "../src/lib/divePointer";
describe("acciones de Mon Dive", () => {
  it("lee una sola acción por turno y las quita del texto", () => {
    const t = "Voy a guardar. [[acción clic x=0.4 y=0.3 | Guardar]] [[acción tecla | ctrl+s]]";
    const a = parseActions(t);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ type: "click", x: 0.4, y: 0.3, label: "Guardar" });
    expect(describeAction(a[0])).toBe("clic en «Guardar»");
    expect(stripPointers(t)).toBe("Voy a guardar.");
  });
  it("lee escribir, tecla y scroll; ignora coordenadas inválidas", () => {
    expect(parseActions("[[acción escribir | hola mundo]]")[0]).toEqual({ type: "type", text: "hola mundo" });
    expect(parseActions("[[acción tecla | Ctrl+S]]")[0]).toEqual({ type: "key", combo: "Ctrl+S" });
    expect(parseActions("[[acción scroll | arriba 4]]")[0]).toEqual({ type: "scroll", direction: "up", amount: 4 });
    expect(parseActions("[[acción clic x=3 y=0.1]]")).toHaveLength(0);
  });
});

import { parseConfirm, riskOf } from "../src/lib/divePointer";
describe("modo autónomo: acciones delicadas", () => {
  it("detecta el aviso de Mon y lo quita del texto", () => {
    expect(parseConfirm("Voy a enviar. [[confirmar | enviará el correo]]")).toBe("enviará el correo");
    expect(stripPointers("Listo [[confirmar | x]] [[acción clic x=0.1 y=0.1 | Enviar]]")).toBe("Listo");
    expect(parseConfirm("nada")).toBe("");
  });
  it("revisa por su cuenta clics, atajos y textos delicados", () => {
    expect(riskOf({ type: "click", x: 0.1, y: 0.1, button: "left", double: false, label: "Pagar ahora" })).toMatch(/delicada/);
    expect(riskOf({ type: "click", x: 0.1, y: 0.1, button: "left", double: false, label: "Buscar" })).toBe("");
    expect(riskOf({ type: "key", combo: "Delete" })).toMatch(/Atajo/);
    expect(riskOf({ type: "key", combo: "ctrl+s" })).toBe("");
    expect(riskOf({ type: "type", text: "4111 1111 1111 1111" })).toMatch(/tarjeta/);
    expect(riskOf({ type: "type", text: "mi contraseña es 123" })).toMatch(/contraseña/);
    expect(riskOf({ type: "type", text: "hola mundo" })).toBe("");
  });
});

import { chromeRiskOf, describeChromeAction, parseChromeActions } from "../src/lib/divePointer";
describe("Mon Chrome: marcas y límites de seguridad", () => {
  it("lee una sola acción de navegador y elimina la marca del texto visible", () => {
    const source = "Voy a abrir el menú. [[chrome clic x=0.42 y=0.31 | Menú]] [[chrome scroll | abajo 3]]";
    const action = parseChromeActions(source)[0];
    expect(action).toEqual({ type: "click", x: 0.42, y: 0.31, label: "Menú" });
    expect(describeChromeAction(action)).toBe("clic en «Menú»");
    expect(stripPointers(source)).toBe("Voy a abrir el menú.");
  });
  it("valida texto, teclas y desplazamiento", () => {
    expect(parseChromeActions("[[chrome escribir | texto normal]]")[0]).toEqual({ type: "type", text: "texto normal" });
    expect(parseChromeActions("[[chrome tecla | enter]]")[0]).toEqual({ type: "key", combo: "enter" });
    expect(parseChromeActions("[[chrome scroll | arriba 4]]")[0]).toEqual({ type: "scroll", direction: "up", amount: 4 });
    expect(parseChromeActions("[[chrome clic x=2 y=0.1]]")).toHaveLength(0);
    expect(parseChromeActions(`[[chrome escribir | ${"x".repeat(501)}]]`)).toHaveLength(0);
  });
  it("exige aprobación extra para acciones que pueden enviar o revelar datos", () => {
    expect(chromeRiskOf({ type: "click", x: 0.2, y: 0.3, label: "Pagar ahora" })).toMatch(/delicada/);
    expect(chromeRiskOf({ type: "click", x: 0.2, y: 0.3, label: "Iniciar sesión" })).toMatch(/delicada/);
    expect(chromeRiskOf({ type: "click", x: 0.2, y: 0.3, label: "Siguiente" })).toMatch(/delicada/);
    expect(chromeRiskOf({ type: "key", combo: "enter" })).toMatch(/formulario/);
    expect(chromeRiskOf({ type: "type", text: "4111 1111 1111 1111" })).toMatch(/pago/);
    expect(chromeRiskOf({ type: "click", x: 0.2, y: 0.3, label: "Abrir menú" })).toBe("");
    expect(chromeRiskOf({ type: "click", x: 0.2, y: 0.3, label: "" })).toMatch(/etiqueta clara/);
    expect(chromeRiskOf({ type: "type", text: "827319" })).toMatch(/código privado/);
    expect(chromeRiskOf({ type: "type", text: "mi código de verificación" })).toMatch(/código privado/);
  });
});
