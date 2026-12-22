// Panel: Mods. Apaga los que trae Mon IA, crea temas, comandos con / y avisos, o sube un mod en JSON.
// Los mods son datos (colores, textos, pedidos): no pueden ejecutar código en el navegador de la gente.
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { db } from "../../lib/firebase";
import { BUILTIN_MODS, cleanMod, cleanModsConfig, isColor, type MonMod } from "../../lib/mods";

const blankTheme = (): MonMod => ({ id: "", name: "", description: "", kind: "tema", builtIn: false, enabled: true, theme: { scheme: "dark", vars: { "--bg": "#0b0f1e", "--panel": "#141a30", "--text": "#eef2ff", "--muted": "#9aa4c4", "--accent": "#6c7bff", "--accent2": "#a5b0ff" } } });
const blankCommands = (): MonMod => ({ id: "", name: "", description: "", kind: "comando", builtIn: false, enabled: true, commands: [{ name: "", desc: "", prompt: "{texto}" }] });
const blankNotice = (): MonMod => ({ id: "", name: "", description: "", kind: "aviso", builtIn: false, enabled: true, notice: { text: "", everyMin: 30 } });
const COLORS: [string, string][] = [["--bg", "Fondo"], ["--panel", "Tarjetas"], ["--text", "Texto"], ["--muted", "Texto suave"], ["--accent", "Color principal"], ["--accent2", "Color de detalles"]];
const slug = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export default function ModsAdmin() {
  const [disabled, setDisabled] = useState<string[] | null>(null); const [custom, setCustom] = useState<MonMod[]>([]);
  const [json, setJson] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!db) return;
    void getDoc(doc(db, "config", "public")).then(s => { const c = cleanModsConfig(s.data()?.mods); setDisabled(c.disabled); setCustom(c.custom); })
      .catch(() => setMsg("No se pudo cargar. Revisa tu sesión de administrador."));
  }, []);
  if (!disabled) return <p className="muted">{msg || "Cargando mods…"}</p>;
  const withId = (m: MonMod) => ({ ...m, id: m.id || slug(m.name) });
  const problem = (m: MonMod, i: number) => {
    const c = cleanMod(withId(m));
    if (!m.name.trim()) return "Ponle un nombre.";
    if (custom.some((x, j) => j !== i && withId(x).id === withId(m).id) || BUILTIN_MODS.some(b => b.id === withId(m).id)) return "Ya hay un mod con ese nombre.";
    if (!c && m.kind === "comando") return "Cada comando necesita un nombre solo con letras (sin espacios, que no sea uno de Mon IA) y un pedido.";
    if (!c && m.kind === "aviso") return "Escribe el texto del aviso y cada cuántos minutos (5 a 240).";
    if (!c) return "Revisa los colores: fondo, texto y color principal son obligatorios.";
    return "";
  };
  const bad = custom.map(problem).find(Boolean);
  const set = (i: number, m: MonMod) => setCustom(custom.map((x, j) => (j === i ? m : x)));
  const save = async () => {
    if (!db || bad) return; setBusy(true); setMsg("");
    try {
      const list = custom.map(m => cleanMod(withId(m))).filter(Boolean);
      await setDoc(doc(db, "config", "public"), { mods: { custom: list, disabled }, updatedAt: serverTimestamp() }, { merge: true });
      setMsg("Guardado. La gente ya los ve en Mods y puede encenderlos.");
    } catch { setMsg("No se pudo guardar."); } finally { setBusy(false); }
  };
  const importJson = () => {
    try {
      const raw = JSON.parse(json) as unknown;
      const items = (Array.isArray(raw) ? raw : [raw]).map(x => cleanMod(x));
      const ok = items.filter((x): x is MonMod => !!x);
      if (!ok.length) throw new Error("x");
      setCustom([...custom, ...ok.filter(m => !custom.some(c => withId(c).id === m.id))]); setJson("");
      setMsg(`Añadí ${ok.length} mod(s)${ok.length < items.length ? `; ${items.length - ok.length} no eran válidos` : ""}. Recuerda guardar.`);
    } catch { setMsg("Ese JSON no es un mod válido. Solo se aceptan temas, comandos y avisos (mira el ejemplo con Descargar)."); }
  };
  const download = (m: MonMod) => {
    const { builtIn: _b, ...rest } = withId(m);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(rest, null, 2)], { type: "application/json" })); a.download = `mod-${rest.id || "nuevo"}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return <div className="monlearns-admin">
    <div className="notice">Los mods cambian cómo se ve y se comporta Mon IA para cada persona: temas, paneles, barra de estado, comandos con / y avisos. Cada quien los enciende en Mods. Aquí puedes crear temas, comandos y avisos, o subir un mod en JSON. Por seguridad, un mod no puede ejecutar código.</div>
    <div className="panel"><h3>Los que trae Mon IA</h3>
      {BUILTIN_MODS.map(b => <label key={b.id} className="check"><input type="checkbox" checked={!disabled.includes(b.id)} onChange={e => setDisabled(e.target.checked ? disabled.filter(x => x !== b.id) : [...disabled, b.id])}/> <b>{b.name}</b> <small className="muted">{b.description}</small></label>)}
    </div>
    <div className="panel"><div className="row between"><h3>Tus mods</h3>
      <div className="row"><button className="secondary small" onClick={() => setCustom([...custom, blankTheme()])}><Plus size={14}/> Tema</button>
        <button className="secondary small" onClick={() => setCustom([...custom, blankCommands()])}><Plus size={14}/> Comandos</button>
        <button className="secondary small" onClick={() => setCustom([...custom, blankNotice()])}><Plus size={14}/> Aviso</button></div></div>
      {!custom.length && <p className="tiny muted">Todavía no has creado ninguno.</p>}
      {custom.map((m, i) => <div key={i} className="cm-row">
        <div className="cm-grid">
          <label className="field">Nombre<input value={m.name} maxLength={40} onChange={e => set(i, { ...m, name: e.target.value, id: m.id && m.id !== slug(m.name) ? m.id : slug(e.target.value) })} placeholder={m.kind === "tema" ? "Volcán" : m.kind === "aviso" ? "Tomar agua" : "Comandos de cocina"}/></label>
          <label className="field cm-wide">Qué hace (lo ve la gente)<input value={m.description} maxLength={200} onChange={e => set(i, { ...m, description: e.target.value })}/></label>
          {m.kind === "tema" && m.theme && <>
            <label className="field">Modo<select value={m.theme.scheme} onChange={e => set(i, { ...m, theme: { ...m.theme!, scheme: e.target.value === "light" ? "light" : "dark" } })}><option value="dark">Oscuro</option><option value="light">Claro</option></select></label>
            <div className="field cm-wide mod-colors">{COLORS.map(([k, label]) => <label key={k}>{label}
              <input type="color" value={isColor(m.theme!.vars[k]) && /^#[0-9a-f]{6}$/i.test(m.theme!.vars[k]) ? m.theme!.vars[k] : "#000000"} onChange={e => set(i, { ...m, theme: { ...m.theme!, vars: { ...m.theme!.vars, [k]: e.target.value, ...(k === "--bg" ? { "--bg2": e.target.value, "--input": e.target.value } : k === "--panel" ? { "--panel2": e.target.value } : {}) } } })}/></label>)}</div>
          </>}
          {m.kind === "comando" && m.commands?.map((c, k) => <div key={k} className="cm-wide mod-cmd">
            <label className="field">/comando<input value={c.name} maxLength={20} onChange={e => set(i, { ...m, commands: m.commands!.map((x, y) => y === k ? { ...x, name: e.target.value.toLowerCase().replace(/[^a-zñ]/g, "") } : x) })} placeholder="receta"/></label>
            <label className="field">Qué hace<input value={c.desc} maxLength={80} onChange={e => set(i, { ...m, commands: m.commands!.map((x, y) => y === k ? { ...x, desc: e.target.value } : x) })} placeholder="Receta paso a paso"/></label>
            <label className="field cm-wide">Pedido a Mon IA ({"{texto}"} es lo que escribe la persona)<textarea rows={2} maxLength={1500} value={c.prompt} onChange={e => set(i, { ...m, commands: m.commands!.map((x, y) => y === k ? { ...x, prompt: e.target.value } : x) })}/></label>
            {m.commands!.length > 1 && <button className="ghost small" onClick={() => set(i, { ...m, commands: m.commands!.filter((_, y) => y !== k) })}><Trash2 size={13}/> Quitar comando</button>}
          </div>)}
          {m.kind === "comando" && (m.commands?.length ?? 0) < 8 && <button className="ghost small cm-wide" onClick={() => set(i, { ...m, commands: [...(m.commands ?? []), { name: "", desc: "", prompt: "{texto}" }] })}><Plus size={13}/> Otro comando</button>}
          {m.kind === "aviso" && m.notice && <>
            <label className="field cm-wide">Texto del aviso<input value={m.notice.text} maxLength={140} onChange={e => set(i, { ...m, notice: { ...m.notice!, text: e.target.value } })} placeholder="Toma un vaso de agua."/></label>
            <label className="field">Cada cuántos minutos<input type="number" min={5} max={240} value={m.notice.everyMin} onChange={e => set(i, { ...m, notice: { ...m.notice!, everyMin: Number(e.target.value) } })}/></label>
          </>}
        </div>
        <div className="row between"><label className="check"><input type="checkbox" checked={m.enabled} onChange={e => set(i, { ...m, enabled: e.target.checked })}/> Disponible</label>
          <div className="row"><button className="ghost small" onClick={() => download(m)}><Download size={14}/> Descargar</button>
            <button className="ghost small" onClick={() => setCustom(custom.filter((_, j) => j !== i))}><Trash2 size={14}/> Quitar</button></div></div>
        {problem(m, i) && <p className="tiny warn">{problem(m, i)}</p>}
      </div>)}
    </div>
    <div className="panel"><h3>Subir un mod (JSON)</h3>
      <p className="tiny muted">Pega uno o varios mods en JSON (por ejemplo, uno que descargaste aquí). Se aceptan temas, comandos y avisos.</p>
      <textarea rows={5} value={json} onChange={e => setJson(e.target.value)} placeholder={'{ "id": "volcan", "name": "Volcán", "kind": "tema", "theme": { "scheme": "dark", "vars": { "--bg": "#140606", "--text": "#fff1ea", "--accent": "#ff5a1f" } } }'}/>
      <div className="row"><button className="secondary small" disabled={!json.trim()} onClick={importJson}><Upload size={14}/> Añadir</button></div>
    </div>
    <div className="row"><button className="primary" disabled={busy || !!bad} onClick={() => void save()}>{busy ? "Guardando…" : "Guardar mods"}</button></div>
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
