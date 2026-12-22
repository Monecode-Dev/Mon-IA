// Reconoce en la caja de texto un enlace de video y dice qué hará Mon IA con él. El servidor decide de verdad (server/videoLinks.ts).
const SITES: [RegExp, string][] = [
  [/^(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?\S*v=|shorts\/|live\/|embed\/)|youtu\.be\/)[\w-]{6,}/i, "YouTube"],
  [/^(?:(?:www\.|m\.)?tiktok\.com\/(?:\S*\/video\/\d+|t\/\w+)|v[mt]\.tiktok\.com\/\w+)/i, "TikTok"],
  [/^(?:www\.)?instagram\.com\/(?:\S*\/)?(?:reels?|p|tv)\/[\w-]+/i, "Instagram"],
  [/^(?:fb\.watch\/\w|(?:www\.|m\.|web\.)?facebook\.com\/(?:\S*\/videos\/|reel\/|share\/[vr]\/|watch\/?\?\S*v=))/i, "Facebook"],
  [/^(?:www\.|mobile\.)?(?:x|twitter)\.com\/\S*\/status\/\d+/i, "X"],
  [/^(?:www\.|player\.)?vimeo\.com\/\S*\d{6,}/i, "Vimeo"],
  [/^(?:(?:www\.)?dailymotion\.com\/video\/|dai\.ly\/)\w+/i, "Dailymotion"],
  [/^(?:(?:www\.|m\.)?twitch\.tv\/(?:videos\/\d+|\S*\/clip\/)|clips\.twitch\.tv\/\w)/i, "Twitch"],
  [/^[^\s/]+\/\S*\.(?:mp4|webm|mov|m4v)(?:[?#]\S*)?$/i, "Video"]
];
export function videoLinkHint(text: string): { url: string; name: string; note: string } | null {
  for (const m of text.matchAll(/https?:\/\/[^\s<>"'`)\]]+/gi)) {
    const rest = m[0].replace(/^https?:\/\//i, "");
    const name = SITES.find(([re]) => re.test(rest))?.[1];
    if (name) return { url: m[0], name, note: name === "YouTube" || name === "Video" ? "Mon IA verá este video al enviarlo" : "Mon IA leerá la descripción y la portada; para que lo vea entero, sube el archivo" };
  }
  return null;
}
