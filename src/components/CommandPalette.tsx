// Mon Platform Intelligence: paleta de comandos globales (Ctrl+K). Ir a cualquier apartado, acciones rápidas
// y los comandos que el administrador agrega en el panel (abren un chat con ese pedido).
import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, CornerDownLeft, Feather, MessageSquarePlus, Moon, Search, Shield, Smartphone, Sparkles } from "lucide-react";
import Mascot from "./Mascot";

interface Item { id: string; label: string; hint: string; icon: React.ReactNode; run: () => void }
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export default function CommandPalette(p: {
  onClose: () => void; isAdmin: boolean; commands: { name: string; prompt: string }[]; tabs: Record<string, string>; visible: (tab: string) => boolean;
  onTab: (t: string) => void; onNew: () => void; onPrompt: (text: string) => void; lite: boolean; setLite: (on: boolean) => void;
  theme: "dark" | "light"; toggleTheme: () => void; onDuet: () => void; onVoice?: () => void; onAdmin?: () => void; onHandoff?: () => void;
}) {
  const [q, setQ] = useState(""); const [sel, setSel] = useState(0); const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const items = useMemo<Item[]>(() => {
    const done = (f: () => void) => () => { f(); p.onClose(); };
    const list: Item[] = [
      { id: "new", label: "Nueva conversación", hint: "Acción", icon: <MessageSquarePlus size={16}/>, run: done(p.onNew) },
      { id: "duet", label: "Hablar con Mon Duet", hint: "Acción", icon: <Mascot kind="duet" size={18} still/>, run: done(p.onDuet) },
      ...(p.onVoice ? [{ id: "voice", label: "Modo voz", hint: "Acción", icon: <AudioLines size={16}/>, run: done(p.onVoice) }] : []),
      ...(p.onHandoff ? [{ id: "handoff", label: "Seguir esta conversación en otro dispositivo", hint: "Acción", icon: <Smartphone size={16}/>, run: done(p.onHandoff) }] : []),
      { id: "lite", label: p.lite ? "Apagar Mon Ligero" : "Encender Mon Ligero (internet lento)", hint: "Ajuste", icon: <Feather size={16}/>, run: done(() => p.setLite(!p.lite)) },
      { id: "theme", label: p.theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro", hint: "Ajuste", icon: <Moon size={16}/>, run: done(p.toggleTheme) },
      ...Object.entries(p.tabs).filter(([t]) => p.visible(t)).map(([t, label]) => ({ id: `tab-${t}`, label: `Ir a ${label}`, hint: "Apartado", icon: <CornerDownLeft size={16}/>, run: done(() => p.onTab(t)) })),
      ...p.commands.map((c, i) => ({ id: `cmd-${i}`, label: c.name, hint: "Comando del equipo", icon: <Sparkles size={16}/>, run: done(() => p.onPrompt(c.prompt)) })),
      ...(p.isAdmin && p.onAdmin ? [{ id: "admin", label: "Abrir el panel de administración", hint: "Administrador", icon: <Shield size={16}/>, run: done(p.onAdmin) }] : [])
    ];
    const n = norm(q.trim());
    return n ? list.filter(i => norm(i.label).includes(n) || norm(i.hint).includes(n)) : list;
  }, [q, p]);
  useEffect(() => setSel(0), [q]);
  return <div className="modal-wrap palette-wrap" onClick={p.onClose}>
    <div className="palette" role="dialog" aria-label="Comandos" onClick={e => e.stopPropagation()}>
      <div className="palette-search"><Search size={16}/><input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Escribe un comando o un apartado…" aria-label="Buscar comando"
        onKeyDown={e => {
          if (e.key === "Escape") p.onClose();
          if (e.key === "ArrowDown") { e.preventDefault(); setSel(i => Math.min(items.length - 1, i + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setSel(i => Math.max(0, i - 1)); }
          if (e.key === "Enter") items[sel]?.run();
        }}/><kbd>Esc</kbd></div>
      <div className="palette-list" role="listbox">{items.length ? items.map((it, i) =>
        <button key={it.id} role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseEnter={() => setSel(i)} onClick={it.run}>
          {it.icon}<span>{it.label}</span><small className="muted">{it.hint}</small></button>)
        : <p className="muted tiny" style={{ padding: 12 }}>No hay comandos con ese nombre.</p>}</div>
      <small className="palette-foot muted">Abre esta paleta en cualquier momento con Ctrl+K (o ⌘K en Mac).</small>
    </div></div>;
}
