import { describe, expect, it } from "vitest";
import { cleanAdInput, httpsUrl, isAdStatus } from "./ads.js";

describe("anuncios", () => {
  it("solo acepta enlaces https", () => {
    expect(httpsUrl("http://x.com")).toBe("");
    expect(httpsUrl("https://x.com/a")).toBe("https://x.com/a");
    expect(typeof cleanAdInput({ title: "Panadería", text: "Pan fresco todos los días", url: "javascript:alert(1)" })).toBe("string");
  });
  it("valida título y texto", () => {
    expect(typeof cleanAdInput({ title: "ab", text: "hola mundo largo" })).toBe("string");
    expect(typeof cleanAdInput({ title: "Panadería", text: "Pan fresco todos los días", url: "https://pan.gt" })).toBe("object");
    expect(isAdStatus("approved") && !isAdStatus("x")).toBe(true);
  });
});
