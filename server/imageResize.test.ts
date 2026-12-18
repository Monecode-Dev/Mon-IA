// Fotos para los modelos de Mon Pics: se reducen a 512 px sin deformarlas y la zona pintada se dice en palabras.
import { describe, expect, it } from "vitest";
import { PNG } from "pngjs";
import { downscale, fitForModel, fitInside, maskArea } from "./imageResize.js";
import { imageSize } from "./images.js";

function png(width: number, height: number, paint: (x: number, y: number) => number): Uint8Array {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const v = paint(x, y); const i = (y * width + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
  return new Uint8Array(PNG.sync.write({ width, height, data } as never));
}

describe("fitForModel", () => {
  it("una foto grande y horizontal queda en 512×288 (misma proporción), en JPEG", () => {
    const out = fitForModel(png(1600, 900, () => 128));
    expect(out[0]).toBe(0xff); expect(out[1]).toBe(0xd8);
    expect(imageSize(out)).toEqual({ width: 512, height: 288 });
  });
  it("una foto vertical de teléfono no se aplasta", () => {
    expect(imageSize(fitForModel(png(720, 1612, () => 40)))).toEqual({ width: 229, height: 512 });
  });
  it("si ya cabe o no se puede leer, se devuelve igual", () => {
    const small = png(300, 200, () => 9);
    expect(fitForModel(small)).toBe(small);
    const junk = new Uint8Array([1, 2, 3, 4]);
    expect(fitForModel(junk)).toBe(junk);
  });
  it("fitInside y downscale conservan la proporción y promedian", () => {
    expect(fitInside(1000, 500, 512)).toEqual({ width: 512, height: 256 });
    expect(fitInside(100, 50, 512)).toEqual({ width: 100, height: 50 });
    const half = downscale({ width: 2, height: 2, data: new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255]) }, 1, 1);
    expect(Array.from(half.data)).toEqual([127.5, 127.5, 127.5, 255].map(Math.floor));
  });
});

describe("maskArea", () => {
  it("dice dónde está la zona pintada", () => {
    expect(maskArea(png(100, 100, (x, y) => (x < 40 && y < 40 ? 255 : 0)))).toBe("the upper left part of the photo");
    expect(maskArea(png(100, 100, (x, y) => (x > 80 && y > 40 && y < 60 ? 255 : 0)))).toBe("a small area in the right side of the photo");
    expect(maskArea(png(100, 100, (x, y) => (y > 70 ? 255 : 0)))).toBe("the lower part of the photo");
    expect(maskArea(png(100, 100, () => 255))).toBe("most of the photo");
  });
  it("sin zona pintada o con una máscara que no se puede leer: null", () => {
    expect(maskArea(png(50, 50, () => 0))).toBeNull();
    expect(maskArea(new Uint8Array([9, 9, 9]))).toBeNull();
  });
});
