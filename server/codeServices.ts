// Mon Code + conectores: le dice a la IA qué servicios tiene conectados la persona (GitHub, MonBase, Firebase…)
// y cómo usarlos en el código, para que trabaje «en Firebase» o «en MonBase» según lo que le pidan.
// Para sumar un conector nuevo a Mon Code basta con agregar su guía en CODE_GUIDES.

export const MONBASE_SDK = "https://monbase-livid.vercel.app/monbase.js";
export const FIREBASE_SDK_VERSION = "13.5.0";

export interface MonBaseProject { id: string; name: string; domains: string[] }
export interface CodeServices {
  /** Conectores conectados y funcionando (ids). */
  connected: string[];
  /** Proyectos de MonBase de la persona (si lo tiene conectado y se pudieron leer). */
  monbase?: MonBaseProject[];
  /** Configuración web pública de Firebase (si lo tiene conectado). */
  firebase?: Record<string, string>;
  /** Repositorio de GitHub vinculado al proyecto abierto en Mon Code. */
  githubRepo?: { repo: string; branch: string };
}

const monbaseGuide = (s: CodeServices) => {
  const list = s.monbase ?? [];
  const ids = list.length ? list.map(p => `«${p.id}» (${p.name}${p.domains.length ? `; dominios: ${p.domains.join(", ")}` : ""})`).join(", ") : "";
  return `### MonBase (conectado) — alternativa a Firebase para juegos y apps HTML
${list.length ? `Proyectos de la persona: ${ids}. Usa el id del proyecto que nombre; si no dice cuál y hay uno solo, usa ese; si hay varios, usa el que mejor encaje y dilo.` : "No se pudieron leer sus proyectos: usa MonBase('ID-DEL-PROYECTO') y dile que lo cambie por el id de su proyecto (Consola de MonBase → Ajustes)."}
Cómo se usa (un solo script, sin npm):
\`<script src="${MONBASE_SDK}"></script>\` y luego \`const mb = MonBase('id-del-proyecto');\`
- Cuentas: \`await mb.auth.login()\` (desde un clic: abre ventana de Google), \`await mb.auth.guest()\`, \`mb.auth.user\`, \`mb.auth.onChange(u => …)\`, \`mb.auth.logout()\`, \`mb.auth.setName(n)\`.
- Base de datos tipo Firestore: \`mb.db.collection('c').doc('id').set(data, { merge: true })\`, \`.get()\` → {id, data, owner, created, updated} o null, \`.update({ puntos: mb.inc(5) })\`, \`.delete()\`, \`.onSnapshot(cb)\` (tiempo real); consultas \`mb.db.collection('c').where('campo','==',v).orderBy('campo','desc').limit(20).get()\` → lista de docs; \`collection('c').add(data)\`.
- Rankings: \`mb.ranking('tablero').submit(puntos)\`, \`await mb.ranking('tablero').top(10)\` → [{rank, name, score}], \`.onSnapshot(cb)\`.
- Archivos (≤3 MB): \`await mb.storage.upload(file)\` → {url}; \`mb.storage.list()\`.
- Clave-valor rápida: \`await mb.get(k)\`, \`mb.set(k, v)\`. Errores: \`MonBase.Error\` (\`e.offline\` sin conexión; los cambios se guardan y se envían al volver la red).
Para que funcione publicada, el dominio de la app debe estar en los dominios del proyecto en MonBase: recuérdaselo si publica en otro dominio.`;
};

const firebaseGuide = (s: CodeServices) => {
  const c = s.firebase!;
  return `### Firebase (conectado) — proyecto «${c.projectId}»
Usa el SDK modular por CDN (sin npm) con type="module":
\`\`\`
import { initializeApp } from "https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app.js";
import { getFirestore, collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit, getDocs, onSnapshot, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInAnonymously, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-auth.js";
const firebaseConfig = ${JSON.stringify(c)};
\`\`\`
Esta configuración es pública (va en el código, no es una contraseña): úsala tal cual. La seguridad está en las reglas de Firestore: si la app guarda datos, incluye un archivo firestore.rules con reglas que exijan sesión (request.auth != null) y dile que las pegue en la consola (Firestore → Reglas). Recuérdale activar en la consola lo que uses (Firestore Database, Authentication → Google o Anónimo) y agregar su dominio en Authentication → Configuración → Dominios autorizados.`;
};

const githubGuide = (s: CodeServices) => `### GitHub (conectado)
${s.githubRepo ? `Este proyecto está vinculado a ${s.githubRepo.repo} (rama ${s.githubRepo.branch}).` : "Este proyecto todavía no está vinculado a un repositorio."} Mon Code puede abrir repositorios, crear uno nuevo y subir los cambios (commit). Tú no subes nada: escribe el código y, si la persona pide subirlo/publicarlo en GitHub, termina normal y di que confirme con el botón «Subir a GitHub» que aparece al final. Nunca digas que no puedes acceder a GitHub.`;

/** Guías por conector. Un conector nuevo que sirva para programar solo necesita una entrada aquí. */
export const CODE_GUIDES: Record<string, { name: string; usable: (s: CodeServices) => boolean; guide: (s: CodeServices) => string }> = {
  monbase: { name: "MonBase", usable: s => s.connected.includes("monbase"), guide: monbaseGuide },
  firebase: { name: "Firebase", usable: s => s.connected.includes("firebase") && !!s.firebase, guide: firebaseGuide },
  github: { name: "GitHub", usable: s => s.connected.includes("github"), guide: githubGuide }
};

/** Texto para el mensaje de sistema de Mon Code. */
export function codeServicesNote(s: CodeServices): string {
  const on = Object.entries(CODE_GUIDES).filter(([, g]) => g.usable(s));
  const has = (id: string) => on.some(([k]) => k === id);
  const backend = has("monbase") && has("firebase")
    ? "Tiene MonBase y Firebase: usa el que la persona nombre («en Firebase», «con MonBase»…). Si pide guardar datos, cuentas o rankings sin decir dónde, usa MonBase para juegos y Firebase para lo demás, y dilo en una línea."
    : has("monbase") ? "Si la app necesita guardar datos, cuentas, tiempo real o rankings y no pide otra cosa, usa MonBase. Si pide Firebase, escríbelo con Firebase (con firebaseConfig de ejemplo) y dile que conecte Firebase en Conectores para poner sus datos reales."
    : has("firebase") ? "Si la app necesita guardar datos, cuentas o tiempo real y no pide otra cosa, usa Firebase. Si pide MonBase, escríbelo con MonBase('ID-DEL-PROYECTO') y dile que conecte MonBase en Conectores."
    : "No tiene MonBase ni Firebase conectados. Si la app necesita base de datos en la nube y la persona nombra una, escríbela con esa usando datos de ejemplo y dile que la conecte en la sección Conectores (MonBase o Firebase) para usar la suya; si no nombra ninguna, guarda en localStorage y menciónale en una línea que puede conectar MonBase o Firebase.";
  const otherNames = s.connected.filter(id => !CODE_GUIDES[id]);
  return `## Servicios de la persona (sección Conectores de Mon IA)
${on.length ? `Conectados y listos para usar en el código: ${on.map(([, g]) => g.name).join(", ")}.` : "No tiene servicios de programación conectados."}${otherNames.length ? ` Otros conectores suyos (los usa Mon IA en el chat): ${otherNames.join(", ")}.` : ""}
${backend}
Nunca escribas en el código claves secretas, contraseñas ni tokens de la persona (las llaves mbk_ de MonBase y los tokens de GitHub son secretos: jamás van en el código).
${on.map(([, g]) => g.guide(s)).join("\n\n")}`.trim();
}

/** ¿La persona pidió subir los cambios a GitHub? (para ofrecerle el botón al terminar). */
export function wantsGithubPush(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(git ?push|haz (un )?commit|hacer (un )?commit|commitea|pushea)\b/.test(t)) return true;
  return /\bgit ?hub\b|\brepo(sitorio)?\b/.test(t) && /\b(s[uú]be(lo|los)?|subir|publ[ií]ca(lo)?|publicar|gu[aá]rda(lo)?|guardar|m[aá]nda(lo)?|mandar|env[ií]a(lo)?|enviar|actual[ií]za(lo)?|actualizar|empuja)\b/.test(t);
}
