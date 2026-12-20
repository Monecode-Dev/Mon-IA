import { useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { AtSign, Blocks, Clapperboard, Crown, FlaskConical, Gamepad2, LogIn, MessageSquare, Pencil, Plus, Search, Settings, LayoutGrid, Trash2, X, Cpu, Megaphone, Globe, Plug, Workflow, Users, Store, Newspaper, Scale, Loader2, Terminal, MonitorUp, GraduationCap, NotebookPen, Presentation, LayoutDashboard, Video, MonitorSmartphone } from "lucide-react";
import type { ChatMeta } from "../lib/types";
import Mascot from "./Mascot";

/** Muestra Mon Videos y Mon Música (se crean en el navegador, sin proveedores externos). */
export const STUDIO_ON = true;
export type Tab = "chat" | "terminal" | "code" | "pics" | "sandbox" | "stickys" | "videos" | "music" | "model3d" | "mirror" | "siteai" | "connectors" | "monlearns" | "mods" | "games" | "pubs" | "arduino" | "plans" | "ads" | "settings" | "flow" | "spaces" | "store" | "pulse" | "lab" | "monGames" | "dive" | "study" | "notes" | "board" | "dash" | "meet" | "desk";

interface Props {
  user: User | null; localMode: boolean; tab: Tab; setTab: (t: Tab) => void; open: boolean; close: () => void;
  chats: ChatMeta[]; activeId: string | null; onSelect: (id: string) => void; onNew: () => void;
  onRename: (id: string, title: string) => void; onDelete: (id: string) => void; onLogin: () => void; onLogout: () => void;
  /** Abre una conversación nueva con Mon Duet (asistente personal). */
  onDuet?: () => void; duetActive?: boolean; onLeaveDuet?: () => void;
  /** Mon Duet necesita Pro o superior: muestra la etiqueta «Pro». */
  duetLocked?: boolean;
  /** Apartados nuevos que esta persona puede ver (según los permisos del panel). */
  extra?: Partial<Record<"flow" | "spaces" | "store" | "pulse" | "lab" | "monGames", boolean>>;
  /** Conversaciones que siguen trabajando en segundo plano o con una rutina sin leer. */
  workingIds?: string[];
}

export default function Sidebar(p: Props) {
  const [q, setQ] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const shown = useMemo(() => p.chats.filter(c => !c.temporary && c.title.toLowerCase().includes(q.trim().toLowerCase())), [p.chats, q]);
  const nav = (t: Tab, icon: React.ReactNode, label: string, extra = "") =>
    <button className={`${p.tab === t ? "nav active" : "nav"}${extra ? ` ${extra}` : ""}`} onClick={() => { p.setTab(t); p.close(); }}>{icon}<span>{label}</span></button>;

  return <>
    {p.open && <div className="scrim" onClick={p.close}/>}
    <aside className={p.open ? "sidebar open" : "sidebar"} aria-label="Menú principal">
      <div className="brand">
        <img className="brand-mark" src="/brand/mon-ia-mark.webp" alt="" width={42} height={42}/>
        <div><strong className="brand-name">Mon <span>IA</span></strong><small>De Clan Peluche X Monecode</small></div>
        <button className="ghost close-side" onClick={p.close} aria-label="Cerrar menú"><X size={18}/></button>
      </div>
      <button className="primary full" onClick={() => { p.onNew(); p.setTab("chat"); p.close(); }}><Plus size={16}/> Nueva conversación</button>
      <nav>
        {p.duetActive && p.tab === "chat" && p.onLeaveDuet
          ? <button className="nav" onClick={() => { p.onLeaveDuet!(); p.close(); }}><MessageSquare size={17}/><span>Chat</span></button>
          : nav("chat", <MessageSquare size={17}/>, "Chat")}
        {p.onDuet && !p.localMode && <button className={p.duetActive && p.tab === "chat" ? "nav duet active" : "nav duet"} onClick={() => { p.onDuet!(); p.close(); }} title="Tu asistente personal"><Mascot kind="duet" size={20} still/><span>Mon Duet</span>{p.duetLocked && <span className="nav-pro">Pro</span>}</button>}
        {nav("pics", <Mascot kind="pics" size={20} still/>, "Mon Pics")}
        {nav("code", <Mascot kind="code" size={20} still/>, "Mon Code")}
        {nav("terminal", <Terminal size={17}/>, "Terminal local", "hide-touch")}
        {nav("stickys", <Mascot kind="stickys" size={20} still/>, "Mon Stickys")}
        {STUDIO_ON && nav("videos", <Mascot kind="video" size={20} still/>, "Mon Videos")}
        {STUDIO_ON && nav("music", <Mascot kind="music" size={20} still/>, "Mon Música")}
        {nav("model3d", <Mascot kind="build" size={20} still/>, "Mon 3D")}
        {nav("mirror", <Clapperboard size={17}/>, "Codemon Mirror")}
        {nav("dive", <MonitorUp size={17}/>, "Mon Dive y Chrome")}
        {!p.localMode && nav("study", <GraduationCap size={17}/>, "Mon Estudio")}
        {!p.localMode && nav("notes", <NotebookPen size={17}/>, "Notas de voz")}
        {nav("board", <Presentation size={17}/>, "Mon Pizarra")}
        {nav("dash", <LayoutDashboard size={17}/>, "Mon Paneles")}
        {!p.localMode && nav("meet", <Video size={17}/>, "Mon en reuniones")}
        {nav("desk", <MonitorSmartphone size={17}/>, "Mon en tu escritorio")}
        {!p.localMode && p.extra?.flow && nav("flow", <Workflow size={17}/>, "Mon Flow")}
        {!p.localMode && p.extra?.spaces && nav("spaces", <Users size={17}/>, "Espacios")}
        {!p.localMode && p.extra?.pulse && nav("pulse", <Newspaper size={17}/>, "Mon Pulse")}
        {!p.localMode && p.extra?.lab && nav("lab", <Scale size={17}/>, "Mon Open Lab")}
        {!p.localMode && p.extra?.monGames && nav("monGames", <Gamepad2 size={17}/>, "Mon Games")}
        {!p.localMode && p.extra?.store && nav("store", <Store size={17}/>, "Tienda Mon")}
        {!p.localMode && nav("connectors", <Plug size={17}/>, "Conectores")}
        {!p.localMode && nav("monlearns", <AtSign size={17}/>, "Monlearns")}
        {nav("mods", <Blocks size={17}/>, "Mods")}
        {nav("siteai", <Globe size={17}/>, "IA en tu página web")}
        {nav("games", <Gamepad2 size={17}/>, "Juegos del clan")}
        {nav("pubs", <LayoutGrid size={17}/>, "Publicaciones")}
        {nav("arduino", <Cpu size={17}/>, "Arduino Local")}
        {nav("sandbox", <FlaskConical size={17}/>, "Sandbox de IA")}
        {nav("plans", <Crown size={17}/>, "Planes")}
        {nav("ads", <Megaphone size={17}/>, "Anuncios")}
        {nav("settings", <Settings size={17}/>, "Configuración")}
      </nav>
      {(p.user || p.chats.length > 0) && <div className="history">
        <div className="search"><Search size={14}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar conversaciones" aria-label="Buscar conversaciones"/></div>
        <ul>{shown.map(c => <li key={c.id} className={c.id === p.activeId && p.tab === "chat" ? "chat-item active" : "chat-item"}>
          {renaming?.id === c.id ? <input autoFocus className="rename" value={renaming.title} maxLength={80}
              onChange={e => setRenaming({ id: c.id, title: e.target.value })}
              onBlur={() => { p.onRename(c.id, renaming.title); setRenaming(null); }}
              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }}/>
            : <button className="chat-title" onClick={() => { p.onSelect(c.id); p.setTab("chat"); p.close(); }} title={c.title}>{p.workingIds?.includes(c.id) ? <Loader2 size={12} className="spin bg-dot" aria-label="Mon sigue trabajando"/> : c.routineUnread ? <span className="unread-dot" aria-label="Respuesta nueva de una rutina"/> : null}{c.title}</button>}
          <button className="ghost small" aria-label="Renombrar" onClick={() => setRenaming({ id: c.id, title: c.title })}><Pencil size={12}/></button>
          <button className="ghost small" aria-label="Eliminar" onClick={() => { if (confirm(`¿Eliminar la conversación «${c.title}»? No se puede deshacer.`)) p.onDelete(c.id); }}><Trash2 size={12}/></button>
        </li>)}
        {!shown.length && <li className="muted tiny">{p.chats.length ? "Sin resultados." : "Aún no tienes conversaciones."}</li>}</ul>
      </div>}
      <div className="sidebar-bottom">
        <div className="user-box">
          {p.user ? <>{p.user.photoURL ? <img src={p.user.photoURL} alt="" referrerPolicy="no-referrer"/> : <div className="avatar">{p.user.displayName?.[0] ?? "U"}</div>}
            <div className="user-info"><b>{p.user.displayName || "Usuario"}</b><small>{p.user.email}</small></div></>
            : <div className="user-info"><b>Invitado</b><small>{p.localMode ? "Historial local en este dispositivo" : "Inicia sesión para sincronizar"}</small></div>}
        </div>
        {p.user ? <button className="secondary full" onClick={p.onLogout}>Cerrar sesión</button>
          : <button className="secondary full" onClick={p.onLogin}><LogIn size={15}/> Continuar con Google</button>}
      </div>
    </aside></>;
}

