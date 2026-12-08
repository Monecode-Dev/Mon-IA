/** Comprime una imagen en el navegador (JPEG) hasta quedar por debajo de maxChars. Valida el tipo. */
export async function compressImage(file: File, maxChars = 650_000, sizes: [number, number][] = [[1024, 0.8], [800, 0.72], [640, 0.62], [480, 0.55]]): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type)) throw new Error("Elige una imagen JPG, PNG, WebP, GIF o BMP.");
  if (file.size > 15 * 1024 * 1024) throw new Error("La imagen pesa más de 15 MB.");
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("No se pudo leer la imagen."); });
  for (const [max, q] of sizes) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < maxChars) return url;
  }
  throw new Error("La imagen es demasiado grande incluso comprimida.");
}
export const kb = (chars: number) => `${Math.round((chars * 3) / 4 / 1024)} KB`;
