// Mon Videos habla solo si la persona lo pide: estas palabras encienden el interruptor «Con voz» (ella puede apagarlo).
export const VOICE_RE = /(?:^|[^\p{L}])(habl(?:e|a|an|en|ando|ar)|dig(?:a|an)|dice|diciendo|narr(?:a|ador|adora|aci[oó]n|e|ando)|voz|voces|voice ?over|locuci[oó]n|locutor(?:a)?|di[aá]logos?|conversaci[oó]n|platic(?:a|an|ando)|cuent(?:e|a) (?:una historia|un cuento)|explic(?:a|ando)|grit(?:a|e|ando)|salud(?:a|e|ando) diciendo)(?![\p{L}])/iu;
export const wantsVoice = (text: string) => VOICE_RE.test(text);
/** Si la persona dice que NO hable, gana eso. */
export const NO_VOICE_RE = /\b(sin (?:voz|voces|narraci[oó]n|di[aá]logos?)|que no hable(?:n)?|mudo|solo m[uú]sica)\b/i;
export const voiceIntent = (text: string): boolean | null => (NO_VOICE_RE.test(text) ? false : wantsVoice(text) ? true : null);
