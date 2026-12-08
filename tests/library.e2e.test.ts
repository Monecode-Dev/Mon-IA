// Biblioteca de imágenes sin Firebase Storage (emulador de Firestore):  npm run test:e2e
import { describe, expect, it } from "vitest";
import * as h from "../server/handlers.js";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const req = (token: Record<string, unknown>, data: unknown) => ({ auth: { uid: "root", token }, data } as never);
describe("biblioteca de imágenes", () => {
  it("guarda la imagen en Firestore y la sirve por GET", async () => {
    const { id } = await h.adminAddLibraryImage(req({ admin: true }, { name: "Mone\n<b>", data: PNG })) as { id: string };
    const img = await h.libraryImage(id);
    expect(img?.type).toBe("image/png");
    expect(img?.body.subarray(1, 4).toString()).toBe("PNG");
    expect(await h.libraryImage("../../users/x")).toBeNull();
    expect(await h.libraryImage("aaaaaaaaaaaaaaaaaaaa")).toBeNull();
  });
  it("rechaza no administradores, SVG/HTML y archivos enormes", async () => {
    await expect(h.adminAddLibraryImage(req({}, { name: "x", data: PNG }))).rejects.toThrow(/administrador/);
    await expect(h.adminAddLibraryImage(req({ admin: true }, { name: "x", data: "data:image/svg+xml;base64,PHN2Zz4=" }))).rejects.toThrow(/JPG/);
    await expect(h.adminAddLibraryImage(req({ admin: true }, { name: "x", data: "data:text/html;base64,PGI+" }))).rejects.toThrow(/JPG/);
    await expect(h.adminAddLibraryImage(req({ admin: true }, { name: "x", data: `data:image/jpeg;base64,${"A".repeat(h.MAX_LIBRARY_IMAGE_CHARS)}` }))).rejects.toThrow(/JPG/);
  });
});
