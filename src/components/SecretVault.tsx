// Mon Secretos: cuadro seguro para guardar y abrir secretos con contraseña.
// Se abre cuando en el chat escribes «guárdame un secreto» o «dime mi secreto», o con /secreto y /secretos.
// El secreto y la contraseña se escriben AQUÍ (no en el chat): se cifran en tu dispositivo y nunca llegan a la IA.
import { useEffect, useMemo, useRef, useState, type Ref } from "react";
import { Copy, Eye, EyeOff, KeyRound, Lock, LockOpen, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { explainError } from "../lib/api";
import { SECRET_PASS_MIN, SECRET_TEXT_MAX, matchSecret, passwordStrength, vault, type SecretIntent, type SecretSummary } from "../lib/secretVault";

type View = { kind: "list" } | { kind: "new" } | { kind: "open"; id: string };
const SHOW_MS = 60_000;

function waitLabel(ms: number) { const m = Math.ceil(ms / 60_000); return m < 60 ? `${m} min` : `${Math.ceil(m / 60)} h`; }

export default function SecretVault({ intent, fromVoice, signedIn, onLogin, onClose }: {
  intent: SecretIntent | null; fromVoice?: boolean; signedIn: boolean; onLogin: () => void; onClose: () => void;
}) {
  const [items, setItems] = useState<SecretSummary[] | null>(null);
  const [view, setView] = useState<View>(intent?.kind === "save" ? { kind: "new" } : { kind: "list" });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [note, setNote] = useState("");
  // Formulario nuevo
  const [name, setName] = useState(intent?.kind === "save" ? intent.name : "");
  const [text, setText] = useState(intent?.kind === "save" && !fromVoice ? intent.text : "");
  const [pass, setPass] = useState(""); const [pass2, setPass2] = useState(""); const [showPass, setShowPass] = useState(false);
  // Abrir
  const [tryPass, setTryPass] = useState(""); const [shown, setShown] = useState<{ id: string; text: string } | null>(null);
  const [left, setLeft] = useState(SHOW_MS);
  const [confirmDel, setConfirmDel] = useState("");
  const passRef = useRef<HTMLInputElement>(null);

  async function load(pickHint?: string) {
    try {
      const r = await vault.list(); setItems(r.items);
      if (pickHint !== undefined) { const m = matchSecret(r.items, pickHint); if (m) setView({ kind: "open", id: m.id }); }
    } catch (e) { setErr(explainError(e)); setItems([]); }
  }
  useEffect(() => { if (signedIn) void load(intent?.kind === "open" ? intent.hint : undefined); }, [signedIn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  // El secreto abierto se oculta solo después de un minuto.
  useEffect(() => {
    if (!shown) return;
    const t0 = Date.now(); setLeft(SHOW_MS);
    const t = setInterval(() => { const l = SHOW_MS - (Date.now() - t0); if (l <= 0) { setShown(null); clearInterval(t); } else setLeft(l); }, 1000);
    return () => clearInterval(t);
  }, [shown]);
  useEffect(() => { setErr(""); setTryPass(""); setConfirmDel(""); if (view.kind === "open") setTimeout(() => passRef.current?.focus(), 50); }, [view]);

  const strength = useMemo(() => passwordStrength(pass), [pass]);
  const current = view.kind === "open" ? items?.find(i => i.id === view.id) ?? null : null;

  async function save() {
    setErr("");
    const n = name.trim(); const t = text.trim();
    if (!n) return setErr("Ponle un nombre al secreto para poder pedirlo después (por ejemplo «Caja fuerte»).");
    if (!t) return setErr("Escribe el secreto.");
    if (pass.length < SECRET_PASS_MIN) return setErr(`La contraseña necesita al menos ${SECRET_PASS_MIN} caracteres.`);
    if (strength.score === 0) return setErr("Esa contraseña es muy fácil de adivinar. Elige otra.");
    if (pass !== pass2) return setErr("Las dos contraseñas no son iguales.");
    setBusy(true);
    try {
      const item = await vault.create(n, t, pass);
      setItems(list => [item, ...(list ?? [])]);
      setText(""); setPass(""); setPass2(""); setName("");
      setNote(`«${item.name}» quedó guardado y cifrado. Para verlo, pide «dime mi secreto ${item.name}» y escribe tu contraseña.`);
      setView({ kind: "list" });
    } catch (e) { setErr(e instanceof Error && !("code" in e) ? e.message : explainError(e)); }
    finally { setBusy(false); }
  }

  async function open() {
    if (!current || !tryPass) return;
    setErr(""); setBusy(true);
    try {
      const plain = await vault.open(current, tryPass);
      setShown({ id: current.id, text: plain }); setTryPass("");
      setItems(list => list?.map(i => i.id === current.id ? { ...i, triesLeft: 5, lockedForMs: 0, lastOpenMs: Date.now() } : i) ?? list);
    } catch (e) {
      setErr(explainError(e)); setTryPass("");
      const d = (e as { details?: { triesLeft?: number; lockedForMs?: number } }).details;
      if (d) setItems(list => list?.map(i => i.id === current.id ? { ...i, triesLeft: d.triesLeft ?? i.triesLeft, lockedForMs: d.lockedForMs ?? i.lockedForMs } : i) ?? list);
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    setBusy(true); setErr("");
    try { await vault.remove(id); setItems(list => list?.filter(i => i.id !== id) ?? list); setView({ kind: "list" }); setNote("Secreto borrado."); }
    catch (e) { setErr(explainError(e)); }
    finally { setBusy(false); setConfirmDel(""); }
  }

  const passInput = (value: string, set: (v: string) => void, label: string, auto: string, ref?: Ref<HTMLInputElement>, onEnter?: () => void) =>
    <label className="vault-field"><span>{label}</span>
      <span className="vault-pass"><input ref={ref} type={showPass ? "text" : "password"} value={value} onChange={e => set(e.target.value)} autoComplete={auto} spellCheck={false} autoCapitalize="off"
        onKeyDown={e => { if (e.key === "Enter" && onEnter) { e.preventDefault(); onEnter(); } }}/>
        <button type="button" className="ghost small" onClick={() => setShowPass(v => !v)} aria-label={showPass ? "Ocultar contraseña" : "Mostrar contraseña"}>{showPass ? <EyeOff size={15}/> : <Eye size={15}/>}</button></span></label>;

  return <div className="modal-wrap" onClick={onClose}><section className="modal vault" role="dialog" aria-modal="true" aria-label="Mis secretos" onClick={e => e.stopPropagation()}>
    <header className="modal-head"><div><h2><Lock size={18}/> Mis secretos</h2><span className="tiny muted">Cifrados con tu contraseña · la IA no los ve</span></div>
      <button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></header>
    <div className="modal-body">
      {!signedIn ? <div className="vault-empty"><p>Para guardar secretos necesitas iniciar sesión con tu cuenta, así quedan protegidos y solo tú puedes pedirlos.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div> : <>
        {fromVoice && view.kind === "new" && <p className="vault-note">Por seguridad, escribe el secreto aquí y no lo digas en voz alta.</p>}
        {note && view.kind === "list" && <p className="vault-ok" role="status">{note}</p>}
        {err && <div className="error" role="alert">{err}</div>}

        {view.kind === "list" && <>
          {items === null ? <p className="muted">Cargando…</p> : items.length === 0 ? <p className="muted">Todavía no tienes secretos guardados.</p> :
            <ul className="vault-list">{items.map(i => <li key={i.id}>
              <button className="vault-item" onClick={() => { setNote(""); setView({ kind: "open", id: i.id }); }}>
                <KeyRound size={16}/><span><b>{i.name}</b><span className="tiny muted">Guardado el {new Date(i.createdMs).toLocaleDateString("es-GT", { dateStyle: "medium" })}{i.lockedForMs > 0 ? ` · bloqueado ${waitLabel(i.lockedForMs)}` : ""}</span></span>
              </button></li>)}</ul>}
          <button className="primary vault-add" onClick={() => { setNote(""); setView({ kind: "new" }); }}><Plus size={16}/> Guardar un secreto nuevo</button>
        </>}

        {view.kind === "new" && <form className="vault-form" onSubmit={e => { e.preventDefault(); void save(); }}>
          <label className="vault-field"><span>Nombre (para pedirlo después)</span><input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="Ej.: Caja fuerte, Wi-Fi de la casa" autoComplete="off"/>
            <small className="tiny muted">El nombre no se cifra: no pongas el secreto en el nombre.</small></label>
          <label className="vault-field"><span>Tu secreto</span><textarea value={text} onChange={e => setText(e.target.value)} maxLength={SECRET_TEXT_MAX} rows={4} autoComplete="off" spellCheck={false}/>
            <small className="tiny muted">{text.length}/{SECRET_TEXT_MAX}</small></label>
          {passInput(pass, setPass, "Contraseña para este secreto", "new-password")}
          {pass && <div className={`vault-meter s${strength.score}`}><i/><span>{strength.label}</span></div>}
          {passInput(pass2, setPass2, "Repite la contraseña", "new-password")}
          <p className="vault-warn">Si olvidas esta contraseña, nadie puede recuperar el secreto, ni el equipo de Mon IA. Usa una que no uses en otros lados.</p>
          <div className="row"><button type="button" className="ghost" onClick={() => setView({ kind: "list" })} disabled={busy}>Ver mis secretos</button>
            <button type="submit" className="primary" disabled={busy}>{busy ? "Cifrando…" : <><Lock size={15}/> Guardar cifrado</>}</button></div>
        </form>}

        {view.kind === "open" && current && <div className="vault-open">
          <h3><KeyRound size={16}/> {current.name}</h3>
          {shown?.id === current.id ? <>
            <pre className="vault-secret">{shown.text}</pre>
            <p className="tiny muted">Se oculta solo en {Math.ceil(left / 1000)} s.</p>
            <div className="row"><button className="ghost" onClick={() => { void navigator.clipboard?.writeText(shown.text); setNote(""); }}><Copy size={15}/> Copiar</button>
              <button className="primary" onClick={() => setShown(null)}><Lock size={15}/> Ocultar</button></div>
          </> : current.lockedForMs > 0 ? <p className="vault-warn">Este secreto está bloqueado por demasiados intentos. Vuelve a probar en {waitLabel(current.lockedForMs)}.</p> : <>
            {passInput(tryPass, setTryPass, "Escribe la contraseña de este secreto", "current-password", passRef, () => void open())}
            {current.triesLeft < 5 && <p className="tiny muted">Te quedan {current.triesLeft} intento{current.triesLeft === 1 ? "" : "s"} antes de que se bloquee.</p>}
            <div className="row"><button className="ghost" onClick={() => setView({ kind: "list" })} disabled={busy}>Volver</button>
              <button className="primary" onClick={() => void open()} disabled={busy || !tryPass}>{busy ? "Comprobando…" : <><LockOpen size={15}/> Abrir</>}</button></div>
          </>}
          <div className="vault-del">{confirmDel === current.id
            ? <><span className="tiny">¿Borrar «{current.name}» para siempre?</span><button className="danger small" onClick={() => void remove(current.id)} disabled={busy}>Sí, borrar</button><button className="ghost small" onClick={() => setConfirmDel("")}>No</button></>
            : <button className="ghost small" onClick={() => setConfirmDel(current.id)}><Trash2 size={14}/> Borrar secreto</button>}</div>
        </div>}
        {view.kind === "open" && !current && items !== null && <p className="muted">Ese secreto ya no existe. <button className="link" onClick={() => setView({ kind: "list" })}>Ver mis secretos</button></p>}

        <details className="vault-how"><summary><ShieldCheck size={15}/> ¿Qué tan seguro es?</summary><ul>
          <li>El secreto se cifra en tu dispositivo (AES-256) con una llave que sale de tu contraseña (PBKDF2, 600 000 vueltas).</li>
          <li>La IA nunca ve el secreto ni la contraseña, y no quedan en el chat.</li>
          <li>En el servidor solo se guarda el secreto cifrado: nadie del equipo de Mon IA puede leerlo.</li>
          <li>Después de 5 contraseñas incorrectas se bloquea 15 minutos, y cada bloqueo dura más.</li>
          <li>No te protege si alguien ve tu pantalla o sabe tu contraseña. El nombre del secreto no va cifrado.</li>
          <li>Si olvidas la contraseña, no hay forma de recuperar el secreto.</li>
        </ul></details>
      </>}
    </div>
  </section></div>;
}
