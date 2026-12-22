// Mon Code: proyectos de varios archivos guardados en Firestore (users/{uid}/codeProjects), historial y utilidades del agente.
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, type Timestamp } from "firebase/firestore";
import { db } from "./firebase";

/** Repositorio de GitHub enlazado: base = huella de cada archivo tal como está en GitHub (para saber qué cambió). */
export interface GithubLink { repo: string; branch: string; sha: string; base: Record<string, string> }
export interface CodeProject { id: string; name: string; files: Record<string, string>; folders: string[]; kind: "web" | "general"; github?: GithubLink; updatedAt?: Timestamp; createdAt?: Timestamp }
/** Huella corta de un archivo (FNV-1a de 32 bits + largo). */
export function fileHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16).padStart(8, "0")}${text.length.toString(36)}`;
}
export const baseOf = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([p, c]) => [p, fileHash(c)]));
/** Qué cambió respecto a GitHub: archivos nuevos o modificados y los borrados. */
export function githubChanges(files: Record<string, string>, base: Record<string, string>): { upserts: Record<string, string>; deletes: string[] } {
  const upserts: Record<string, string> = {};
  for (const [p, c] of Object.entries(files)) if (base[p] !== fileHash(c)) upserts[p] = c;
  return { upserts, deletes: Object.keys(base).filter(p => !(p in files)) };
}
export async function linkGithub(uid: string, id: string, github: GithubLink) {
  await setDoc(doc(col(uid), id), { github, updatedAt: serverTimestamp() }, { merge: true });
}
export const MAX_PROJECT_CHARS = 750_000; // un documento de Firestore admite ~1 MB
export const projectChars = (files: Record<string, string>) => Object.entries(files).reduce((n, [p, c]) => n + p.length + c.length, 0);

export const STARTER: Record<string, string> = {
  "index.html": `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>Mi proyecto</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>¡Hola desde Mon Code!</h1>\n  <button id="boton">Púlsame</button>\n  <script src="main.js"></script>\n</body>\n</html>\n`,
  "style.css": `body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #0b1430;\n  color: #fff;\n}\nbutton {\n  font-size: 1.2rem;\n  padding: .6em 1.2em;\n  border-radius: 12px;\n  border: 0;\n  background: #2a8cff;\n  color: #fff;\n}\n`,
  "main.js": `const boton = document.getElementById("boton");\nlet clics = 0;\nboton.addEventListener("click", () => {\n  clics++;\n  boton.textContent = \`Clics: \${clics}\`;\n});\n`
};

const col = (uid: string) => collection(db!, "users", uid, "codeProjects");
export async function createProject(uid: string, name: string, files: Record<string, string> = STARTER, folders: string[] = [], github?: GithubLink, kind: CodeProject["kind"] = "web"): Promise<string> {
  const ref = doc(col(uid));
  await setDoc(ref, { name: name.slice(0, 60) || "Proyecto", files, folders, kind, ...(github ? { github } : {}), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}
export async function saveProject(uid: string, p: Pick<CodeProject, "id" | "name" | "files" | "folders" | "kind">) {
  if (projectChars(p.files) > MAX_PROJECT_CHARS) throw new Error("El proyecto pasa de ~750 KB y no se puede guardar en la nube. Borra archivos grandes o descárgalo en ZIP.");
  await setDoc(doc(col(uid), p.id), { name: p.name.slice(0, 60), files: p.files, folders: p.folders, kind: p.kind, updatedAt: serverTimestamp() }, { merge: true });
}
export const deleteProject = (uid: string, id: string) => deleteDoc(doc(col(uid), id));

/** Historial: foto del proyecto antes de un cambio importante (máx. 20 por proyecto). */
export async function snapshot(uid: string, id: string, files: Record<string, string>, note: string) {
  if (projectChars(files) > MAX_PROJECT_CHARS) return;
  const h = collection(db!, "users", uid, "codeProjects", id, "history");
  await addDoc(h, { files, note: note.slice(0, 200), at: serverTimestamp() });
  const all = await getDocs(query(h, orderBy("at", "desc"), limit(40)));
  await Promise.all(all.docs.slice(20).map(d => deleteDoc(d.ref)));
}
export async function listHistory(uid: string, id: string) {
  const s = await getDocs(query(collection(db!, "users", uid, "codeProjects", id, "history"), orderBy("at", "desc"), limit(20)));
  return s.docs.map(d => ({ id: d.id, ...(d.data() as { files: Record<string, string>; note: string; at?: Timestamp }) }));
}

export { parseAgentReply, lineDiff, type AgentChange } from "./codeReply";
/** Revisión rápida de sintaxis (sin ejecutar nada): JSON y JavaScript clásico. */
export function syntaxProblems(path: string, code: string): { line: number; message: string }[] {
  const ext = path.split(".").pop()?.toLowerCase();
  try {
    if (ext === "json") JSON.parse(code);
    else if (ext === "js" && !/^\s*(import|export)\s/m.test(code)) new Function(code); // solo compila, no ejecuta
  } catch (e) {
    const msg = (e as Error).message;
    const pos = /position (\d+)/.exec(msg); const line = pos ? code.slice(0, Number(pos[1])).split("\n").length : 0;
    return [{ line, message: msg }];
  }
  return [];
}
/** Script que se inyecta en la vista previa para enviar los errores de la consola al editor. */
export const CONSOLE_BRIDGE = `<script>(function(){function s(t,a){try{parent.postMessage({__monCode:1,type:t,msg:Array.prototype.map.call(a,function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(" ").slice(0,500)},"*")}catch(e){}}
var E=console.error,W=console.warn,L=console.log;console.error=function(){s("error",arguments);E.apply(console,arguments)};console.warn=function(){s("warn",arguments);W.apply(console,arguments)};console.log=function(){s("log",arguments);L.apply(console,arguments)};
addEventListener("error",function(ev){s("error",[ev.message+(ev.lineno?" (línea "+ev.lineno+")":"")])});addEventListener("unhandledrejection",function(ev){s("error",["Promesa rechazada: "+(ev.reason&&ev.reason.message||ev.reason)])});})();</script>`;
