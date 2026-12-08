import { call } from "./api";
import { compressImage } from "./image";

/** Tamaños de compresión para imágenes guardadas en Mon IA (caben en un documento de Firestore). */
export const LIB_SIZES: [number, number][] = [[1600, 0.85], [1280, 0.8], [1024, 0.78], [800, 0.7], [640, 0.6]];
export const LIB_MAX_CHARS = 880_000;

/**
 * Guarda una imagen en el servidor (Firestore, colección libraryImages) y devuelve su URL pública https.
 * No necesita Firebase Storage. Solo para administradores.
 */
export async function storeImageData(name: string, data: string): Promise<string> {
  const { data: { id } } = await call.adminAddLibraryImage({ name: name.slice(0, 100) || "Imagen", data });
  return `${window.location.origin}/api/libraryImage?id=${id}`;
}
export async function storeImageFile(file: File): Promise<string> {
  return storeImageData(file.name.replace(/\.[a-z0-9]+$/i, ""), await compressImage(file, LIB_MAX_CHARS, LIB_SIZES));
}
