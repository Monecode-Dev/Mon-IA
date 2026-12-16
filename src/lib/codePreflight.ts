// Mon Code: revisión previa antes de subir a GitHub. Gratis e instantánea (no usa la IA ni gasta mensajes).
// Mira solo lo que se va a subir: secretos que no deben salir, archivos que no deberían estar en un repositorio
// y errores que romperían el proyecto.
import { isBinaryContent } from "./projectFiles";
import { duplicateGlobals, syntaxProblems } from "./codeLint";

export interface Preflight {
  /** Cosas graves: secretos o código que no compila. Se pide confirmación antes de subir. */
  blocking: string[];
  /** Avisos que no frenan la subida. */
  warnings: string[];
}

interface SecretRule { name: string; re: RegExp }
const SECRETS: SecretRule[] = [
  { name: "token de GitHub", re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { name: "llave privada", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { name: "llave de AWS", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "llave secreta de MonBase (mbk_)", re: /\bmbk_[A-Za-z0-9]{12,}\b/ },
  { name: "llave tipo «sk-» (OpenAI u otra)", re: /\bsk-[A-Za-z0-9_-]{24,}\b/ },
  { name: "contraseña o token escrito en el código", re: /\b(?:password|passwd|contrase(?:ñ|n)a|secret|token|api[_-]?key)\b["']?\s*[:=]\s*["'][^"'\s]{10,}["']/i }
];
/** La config web de Firebase (apiKey «AIza…») es pública por diseño: solo se avisa si no parece esa config. */
const GOOGLE_KEY = /\bAIza[0-9A-Za-z_-]{35}\b/;
const ENV_FILE = /(^|\/)\.env(\.[\w.-]+)?$|(^|\/)(id_rsa|id_ed25519)$|\.(pem|p12|pfx|keystore)$|(^|\/)serviceAccount[\w.-]*\.json$/i;
const BIG_FILE = 200_000;
const JUNK = /(^|\/)(\.DS_Store|Thumbs\.db|node_modules\/|\.idea\/|\.vscode\/)/;

const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;

/** Revisa los archivos que se van a subir (changed) dentro del proyecto completo (files). */
export function preflight(files: Record<string, string>, changed: string[]): Preflight {
  const blocking: string[] = []; const warnings: string[] = [];
  for (const path of changed) {
    const text = files[path];
    if (ENV_FILE.test(path)) blocking.push(`${path}: parece un archivo con secretos (llaves o credenciales). No debería subirse a un repositorio.`);
    if (typeof text !== "string" || isBinaryContent(text)) continue;
    for (const r of SECRETS) {
      const m = r.re.exec(text);
      if (m) blocking.push(`${path} (línea ${lineOf(text, m.index)}): ${r.name}. Bórralo del código y revócalo en su servicio si ya era real.`);
    }
    const g = GOOGLE_KEY.exec(text);
    if (g && !/authDomain|firebaseConfig|projectId/.test(text)) warnings.push(`${path} (línea ${lineOf(text, g.index)}): llave de Google. Si no es la configuración pública de Firebase, no la subas.`);
    if (text.length > BIG_FILE) warnings.push(`${path}: pesa ${Math.round(text.length / 1000)} KB; al volver a abrir el repositorio en Mon Code, los archivos grandes no se abren.`);
    if (JUNK.test(path)) warnings.push(`${path}: es un archivo de sistema o de tu editor; normalmente no va en el repositorio.`);
  }
  const mine = Object.fromEntries(Object.entries(files).filter(([p]) => /\.(m?js|html?)$/i.test(p)));
  const code = [...syntaxProblems(mine), ...duplicateGlobals(mine)].filter(p => changed.some(c => p.includes(c)) || !changed.length);
  for (const p of code.slice(0, 5)) blocking.push(`Código que no compila o repite variables: ${p}`);
  if (code.length > 5) warnings.push(`…y ${code.length - 5} problema(s) de código más.`);
  return { blocking, warnings };
}
