// «Mon Local»: instala y activa el modo sin Internet con un solo botón, desde el selector de modelos.
import { useEffect, useState } from "react";
import { Check, Cloud, HardDrive, MessageCircle, X } from "lucide-react";
import AutoSetup from "./AutoSetup";
import InstallCenter from "./InstallCenter";
import { PHONE_MODELS, downloadedPhoneModels, phoneSupport } from "../lib/phoneLocal";
import { pickPhoneModel } from "../lib/autoSetup";
import type { AiMode } from "../lib/monLocal";

const mobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export default function LocalSetupDialog({ aiMode, setAiMode, onClose, onChat, onOpenTab }: { aiMode: AiMode; setAiMode: (m: AiMode) => void; onClose: () => void; onChat: () => void; onOpenTab: (t: string) => void }) {
  const mode = mobile() ? "phone" : "computer";
  const active = aiMode === "computer" || aiMode === "phone";
  const [size, setSize] = useState<number | null>(null);
  useEffect(() => {
    void Promise.all([phoneSupport(), downloadedPhoneModels()]).then(([s, have]) => { const id = pickPhoneModel(s, PHONE_MODELS); setSize(id && !have.includes(id) ? PHONE_MODELS.find(m => m.id === id)!.sizeMB : 0); }).catch(() => undefined);
  }, []);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", f); return () => document.removeEventListener("keydown", f); }, [onClose]);
  return <div className="modal-wrap" onClick={onClose}><div className="modal local-setup" role="dialog" aria-modal="true" aria-label="Mon Local" onClick={e => e.stopPropagation()}>
    <div className="modal-head"><h2><HardDrive size={18}/> Mon Local</h2><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={17}/></button></div>
    <div className="modal-body">
      {active ? <>
        <p className="local-on"><Check size={17}/> <b>Mon Local está activo.</b></p>
        <p className="muted tiny">Tus chats se quedan en este equipo y funcionan sin Internet. Es un modelo más pequeño que los de la nube: puede equivocarse más y no ve imágenes ni videos.</p>
        <div className="row wrap"><button className="primary" onClick={onChat}><MessageCircle size={16}/> Empezar a chatear</button><button className="ghost small" onClick={() => { setAiMode("cloud"); onClose(); }}><Cloud size={14}/> Volver a la nube</button></div>
      </> : <>
        <p>Usa Mon IA {mode === "phone" ? "dentro de tu teléfono" : "en tu computadora"}, sin Internet, gratis y con tus chats solo aquí.</p>
        <p className="muted tiny">{mode === "computer" ? "Si ya tienes MonLocal, Ollama o LM Studio abiertos, los usa. Si no, " : "Con el botón "}{size === 0 ? "usa el modelo que ya descargaste." : `se descarga un modelo pequeño${size ? ` de ${size} MB` : ""} una sola vez${mode === "phone" ? " (mejor con Wi-Fi)" : ""}.`}</p>
        <AutoSetup quick mode={mode} onDone={ok => { if (ok) setAiMode(mode); }}/>
      </>}
      <details className="inst-more"><summary>Más cosas para instalar</summary><InstallCenter onOpenTab={onOpenTab}/></details>
    </div></div></div>;
}
