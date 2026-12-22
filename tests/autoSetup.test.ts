import { describe, expect, it } from "vitest";
import { pickComputerModel, pickPhoneModel } from "../src/lib/autoSetup";
import { sentences } from "../src/lib/voiceMode";
import { FRAME_SIZES } from "../src/lib/screenShare";

const GB = 1024 ** 3;
const PHONE = [{ id: "qwen2.5-0.5b", sizeMB: 491, minRamGB: 3 }, { id: "qwen2.5-1.5b", sizeMB: 1117, minRamGB: 6 }];

describe("pickComputerModel", () => {
  it("elige el más grande que cabe en RAM y disco", () => {
    expect(pickComputerModel(16 * GB, 100 * GB)?.tag).toBe("qwen2.5:7b");
    expect(pickComputerModel(6 * GB, 100 * GB)?.tag).toBe("qwen2.5:1.5b");
    expect(pickComputerModel(2.5 * GB, 100 * GB)?.tag).toBe("qwen2.5:0.5b");
  });
  it("respeta el disco: sin espacio para el grande, baja de modelo", () => {
    expect(pickComputerModel(32 * GB, 3 * GB)?.tag).toBe("qwen2.5:1.5b");
    expect(pickComputerModel(32 * GB, 0.2 * GB)).toBeNull();
  });
  it("sin datos de RAM usa el más ligero", () => { expect(pickComputerModel(null, 50 * GB)?.tag).toBe("qwen2.5:0.5b"); });
});

describe("pickPhoneModel", () => {
  it("0.5B por defecto, 1.5B solo con 8 GB", () => {
    expect(pickPhoneModel({ wasm: true, ramGB: 4, freeMB: 5000 }, PHONE)).toBe("qwen2.5-0.5b");
    expect(pickPhoneModel({ wasm: true, ramGB: 8, freeMB: 5000 }, PHONE)).toBe("qwen2.5-1.5b");
    expect(pickPhoneModel({ wasm: true, webgpu: false, ramGB: 8, freeMB: 5000 }, PHONE)).toBe("qwen2.5-0.5b");
    expect(pickPhoneModel({ wasm: true, ramGB: 8, freeMB: 800 }, PHONE)).toBe("qwen2.5-0.5b");
  });
  it("sin WebAssembly o sin espacio devuelve null", () => {
    expect(pickPhoneModel({ wasm: false, ramGB: 8, freeMB: 5000 }, PHONE)).toBeNull();
    expect(pickPhoneModel({ wasm: true, ramGB: 8, freeMB: 100 }, PHONE)).toBeNull();
  });
});

describe("sentences (voz más rápida)", () => {
  const t = "Claro que sí, con mucho gusto te explico cómo se hace esto, paso a paso y sin prisa";
  it("la primera frase puede salir en una coma (desde 24 letras); sin el modo rápido espera al punto", () => {
    expect(sentences(t, true).ready[0]).toBe("Claro que sí, con mucho gusto te explico cómo se hace esto,");
    expect(sentences(t, false).ready).toEqual([]);
  });
  it("las frases siguientes siguen cortando solo en punto", () => {
    const r = sentences("Hola, qué tal estás hoy amigo. Estoy muy bien gracias por preguntar. Y tú", true);
    expect(r.ready).toEqual(["Hola, qué tal estás hoy amigo.", "Estoy muy bien gracias por preguntar."]);
    expect(r.rest).toBe("Y tú");
  });
});

describe("Mon Dive", () => { it("las capturas bajan de tamaño hasta caber", () => { expect(FRAME_SIZES.map(f => f[0])).toEqual([...FRAME_SIZES.map(f => f[0])].sort((a, b) => b - a)); }); });
