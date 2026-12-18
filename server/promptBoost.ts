// Post procesado del prompt: antes de crear una imagen o un video, un modelo Mon mejora un poco lo que pidió la persona
// para que el modelo de imagen o video entienda bien qué hacer. Lógica pura y comprobable.

export type BoostTask = "create" | "edit" | "inpaint" | "video" | "reference";
/** ¿Es un anuncio, póster, banner o algo de marca? */
export const isAdRequest = (p: string) => /\b(anuncio|anuncios|publicidad|publicitari[oa]|p[oó]ster|poster|banner|flyer|volante|afiche|cartel|promo(ci[oó]n)?|campa[nñ]a|marca|branding|logo|producto|comercial|post para (instagram|facebook|redes)|ad\b|ads\b|advert)/i.test(p);
/** Texto exacto que la persona quiere dentro de la imagen («entre comillas»). */
export function quotedText(p: string): string[] {
  return [...p.matchAll(/["“«']([^"”»']{2,60})["”»']/g)].map(m => m[1].trim()).filter(Boolean).slice(0, 3);
}
export const KEEP_SAME = "Keep the same main subject and identity (face, body, proportions, clothing, colors), the same pose, camera angle, composition, lighting and background. Change only what is requested.";

export function boostSystem(task: BoostTask, ad: boolean): string {
  const base = "You rewrite a user's request (usually in Spanish) into ONE excellent prompt in English for an AI model. Keep the user's intent exactly; do not add new subjects, people, brands or text they did not ask for. Output ONLY the prompt, one paragraph, no quotes, no lists, no explanations, at most 110 words.";
  if (task === "edit" || task === "inpaint") return `${base} This is an EDIT of an existing photo: describe only the requested change precisely (what, where, color, material). Do not describe the rest of the photo.`;
  if (task === "reference") return `${base} The user attached reference photos of a character or subject that must stay the same: refer to it as "the character from the reference image" (or "the subject from the reference image") and do NOT describe its looks, colors or clothes; describe only the new scene, pose, action, setting, composition, lighting and style they want.`;
  if (task === "video") return `${base} This is for a short VIDEO clip: describe the subject, the action in order, the camera movement (dolly, pan, orbit, close-up), lighting, mood and visual style in present tense.${ad ? " It is a professional brand commercial: premium cinematic look, smooth camera moves, product or brand as the hero, clean modern color grade, studio-quality lighting, ending on a clean hero shot with space for a logo and call to action. No cheesy effects." : " Aim for a polished, cinematic, high-quality look."}`;
  return `${base} Describe subject, setting, composition, visual style, lighting, color palette and camera or lens.${ad ? " It is a professional ADVERTISEMENT: clean modern layout like a top brand campaign, product or subject as the hero, studio lighting, balanced negative space for a headline, consistent brand colors, sharp focus, high-end commercial photography or polished graphic design. If the user gave exact words for the image, include them once as: with the text \"...\" in bold clean sans-serif typography. Otherwise ask for no text." : " Make it visually rich and coherent, high detail."}`;
}
/** Limpia la respuesta del modelo; si sale mal, se usa el prompt original. */
export function cleanBoost(answer: string, original: string, task: BoostTask): string {
  let a = answer.replace(/^\s*```[a-z]*\s*|```\s*$/gi, "").replace(/^\s*(prompt|english prompt)\s*:\s*/i, "").replace(/\s+/g, " ").trim().replace(/^["'“]+|["'”]+$/g, "");
  if (a.length < 8 || a.length > 1400 || /^(lo siento|no puedo|i can'?t|i cannot|sorry)/i.test(a)) a = original;
  // Texto exacto pedido entre comillas: se asegura que siga ahí.
  for (const t of quotedText(original)) if (!a.includes(t)) a += ` With the text "${t}".`;
  if ((task === "edit" || task === "inpaint") && !a.includes("Keep the same")) a = `${a} ${KEEP_SAME}`;
  return a.slice(0, 1500);
}
