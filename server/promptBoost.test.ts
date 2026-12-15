// Post procesado del prompt de imágenes y videos.
import { describe, expect, it } from "vitest";
import { KEEP_SAME, boostSystem, cleanBoost, isAdRequest, quotedText } from "./promptBoost.js";

describe("post procesado del prompt", () => {
  it("detecta anuncios y texto entre comillas", () => {
    expect(isAdRequest("Haz un anuncio de mi tienda de pan")).toBe(true);
    expect(isAdRequest("un gato en la luna")).toBe(false);
    expect(quotedText('póster que diga "Pan Fresco" y «2x1»')).toEqual(["Pan Fresco", "2x1"]);
  });
  it("el sistema cambia para anuncios, ediciones y videos", () => {
    expect(boostSystem("create", true)).toContain("ADVERTISEMENT");
    expect(boostSystem("edit", false)).toContain("EDIT");
    expect(boostSystem("video", true)).toContain("commercial");
  });
  it("limpia y protege la respuesta", () => {
    expect(cleanBoost("Prompt: A cat on the moon, cinematic", "gato", "create")).toBe("A cat on the moon, cinematic");
    expect(cleanBoost("Lo siento, no puedo", "un gato", "create")).toBe("un gato");
    expect(cleanBoost("Bakery poster", 'anuncio que diga "Pan Fresco"', "create")).toContain('"Pan Fresco"');
    expect(cleanBoost("Make the shirt red", "camisa roja", "edit")).toContain(KEEP_SAME);
  });
});
