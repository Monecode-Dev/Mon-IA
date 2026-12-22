import { memo, useMemo, useRef, useState, type ReactNode } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, FileText, ImagePlus } from "lucide-react";
import { extractFiles, safePath } from "../lib/files";
import PollWidget from "./PollWidget";
import InteractionCard from "./InteractionCard";
import type { SpecialInteraction } from "../lib/publicConfig";
import { plainMath } from "../lib/plainMath";
import { looksLikeChart } from "../lib/chartSpec";
import { ChartBlock, SheetTable } from "./ChartBlock";
import { DiagramBlock, SlidesBlock } from "./VisualBlocks";
import { stripPointers } from "../lib/divePointer";

/** Bloque que es un archivo (```pdf:informe.pdf): el archivo ya sale en su tarjeta, así que aquí solo queda plegado. */
function FileSource({ name, kind, code }: { name: string; kind: string; code: string }) {
  return <details className="file-src">
    <summary><FileText size={14}/> <b>{name}</b> <span className="muted">· ver contenido</span></summary>
    <CodeBlock lang={`${kind}:${name}`} code={code}/>
  </details>;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [done, setDone] = useState(false);
  return <div className="codeblock">
    <div className="codebar"><span>{lang.includes(":") ? <><b>{lang.slice(lang.indexOf(":") + 1)}</b> · {lang.slice(0, lang.indexOf(":"))}</> : lang || "código"}</span>
      <button className="ghost small" onClick={() => { void navigator.clipboard.writeText(code).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>
        {done ? <><Check size={13}/> Copiado</> : <><Copy size={13}/> Copiar</>}
      </button></div>
    <pre><code>{code}</code></pre>
  </div>;
}

// react-markdown NO renderiza HTML crudo por defecto: el contenido del modelo no puede inyectar scripts.
function MonImageRequest({ raw, onGenerate }: { raw: string; onGenerate?: (prompt: string) => void | Promise<boolean> }) {
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  let data: { prompt?: string } = {};
  try { data = JSON.parse(raw); } catch { return <CodeBlock lang="mon-image · JSON no válido" code={raw}/>; }
  const prompt = typeof data.prompt === "string" ? data.prompt.trim().slice(0, 1000) : "";
  if (!prompt) return <CodeBlock lang="mon-image · falta prompt" code={raw}/>;
  return <div className="mon-image-request"><b><ImagePlus size={16}/> Solicitud para Mon Pics</b><p>{prompt}</p><button className="primary small" disabled={!onGenerate || busy || done} onClick={async () => { setBusy(true); try { const result = await onGenerate?.(prompt); if (result !== false) setDone(true); } finally { setBusy(false); } }}>{done ? "Imagen creada" : "Crear imagen con Mon Pics"}</button></div>;
}

const REMARK = [remarkGfm];

function Markdown({ text: rawText, onAction, onGenerateImage }: { text: string; onAction?: (prompt: string) => void; onGenerateImage?: (prompt: string) => void | Promise<boolean> }) {
  const text = useMemo(() => stripPointers(rawText), [rawText]);
  // Archivos que salen en su tarjeta (aunque el nombre esté en la línea anterior): su contenido queda plegado.
  const fileByContent = useMemo(() => new Map(extractFiles(text).map(f => [f.content.trim(), f.path])), [text]);
  // Lo que cambia entre dibujos va en una referencia: así los componentes de abajo son SIEMPRE los mismos y React no
  // vuelve a crear las gráficas, hojitas y tarjetas cada vez que la pantalla se mueve (antes se reiniciaban al deslizar el dedo).
  const live = useRef({ onAction, onGenerateImage, fileByContent });
  live.current = { onAction, onGenerateImage, fileByContent };
  const body = useMemo(() => plainMath(text), [text]);
  const components = useMemo<Components>(() => {
    const actFn = (p: string) => live.current.onAction?.(p);
    const genFn = (p: string) => live.current.onGenerateImage?.(p) as void | Promise<boolean>;
    return {

      a: ({ href, children }) => /^https?:\/\//i.test(href ?? "") ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a> : <>{children}</>,
      img: ({ src, alt }) => /^(https:\/\/|data:image\/(?:png|jpe?g|webp|gif);base64,|\/api\/(?:knowledgeImage|libraryImage)\?id=[A-Za-z0-9_-]+$)/i.test(src ?? "") ? (alt && alt !== "Imagen" ? <span className="kb-figure"><img className="md-image" src={src} alt={alt} loading="lazy"/><span className="kb-caption">{alt}</span></span> : <img className="md-image" src={src} alt={alt ?? "Imagen"} loading="lazy"/>) : null,
      pre: ({ children }) => <>{children}</>,
      table: ({ children }) => <SheetTable>{children}</SheetTable>,
      code: ({ className, children }) => {
        const code = String(children).replace(/\n$/, "");
        // Se decide en cada dibujo si hay acciones (sin cambiar el componente, así nada se vuelve a crear).
        const act = live.current.onAction ? actFn : undefined;
        const gen = live.current.onGenerateImage ? genFn : undefined;
        const lang = /language-(\S+)/.exec(className ?? "")?.[1];
        // La gráfica se dibuja aunque la etiqueta venga como «json:mon-chart», «mon-chart json» o un ```json con forma de gráfica.
        const parts = (lang ?? "").toLowerCase().split(/[:\s,]+/);
        if (parts.some(p => p === "mon-chart" || p === "chart" || p === "monchart") || ((!lang || parts[0] === "json") && !parts[1] && looksLikeChart(code))) return <ChartBlock raw={code}/>;
        if (parts.some(p => p === "mon-slides" || p === "slides" || p === "hojitas")) return <SlidesBlock raw={code}/>;
        if (parts.some(p => p === "mon-diagram" || p === "diagram" || p === "mon-tree" || p === "mon-mindmap")) return <DiagramBlock raw={code}/>;
        if (lang === "mon-poll") return <PollWidget raw={code} onAction={act}/>;
        if (lang === "mon-image") return <MonImageRequest raw={code} onGenerate={gen}/>;
        if (lang === "mon-card") {
          try {
            const x = JSON.parse(code) as Partial<SpecialInteraction>;
            const validUrl = (v: unknown) => { if (typeof v !== "string") return ""; try { const u = new URL(v); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };
            const buttons = Array.isArray(x.buttons) ? x.buttons.slice(0, 4).filter(b => b && typeof b.label === "string" && typeof b.prompt === "string") : [];
            const card: SpecialInteraction = { id: "ai-card", enabled: true, trigger: "", match: "contains", title: typeof x.title === "string" ? x.title.slice(0, 100) : "", note: typeof x.note === "string" ? x.note.slice(0, 1000) : "", appearance: x.appearance === "sticky" || x.appearance === "paper" ? x.appearance : "card", imagePosition: x.imagePosition === "side" ? "side" : "top", imageUrl: validUrl(x.imageUrl), audioUrl: validUrl(x.audioUrl), videoUrl: validUrl(x.videoUrl), audioFadeInMs: Number.isFinite(x.audioFadeInMs) ? Math.min(30000, Math.max(0, Number(x.audioFadeInMs))) : 0, audioFadeOutMs: Number.isFinite(x.audioFadeOutMs) ? Math.min(30000, Math.max(0, Number(x.audioFadeOutMs))) : 0, videoFadeInMs: Number.isFinite(x.videoFadeInMs) ? Math.min(30000, Math.max(0, Number(x.videoFadeInMs))) : 0, videoFadeOutMs: Number.isFinite(x.videoFadeOutMs) ? Math.min(30000, Math.max(0, Number(x.videoFadeOutMs))) : 0,  buttons };
            return <InteractionCard rule={card} onSend={act}/>;
          } catch { return <CodeBlock lang="mon-card · JSON no válido" code={code}/>; }
        }
        const named = lang ? /^([\w+#-]+):(.+)$/.exec(lang) : null;
        const fileName = named ? safePath(named[2]) : lang && /\.[a-z0-9]+$/i.test(lang) ? safePath(lang) : null;
        const asFile = live.current.fileByContent.get(code.trim());
        if (!fileName && asFile && code.includes("\n")) return <FileSource name={asFile} kind={lang ?? asFile.split(".").pop() ?? ""} code={code}/>;
        if (fileName) return <FileSource name={fileName} kind={named?.[1] ?? fileName.split(".").pop() ?? ""} code={code}/>;
        return lang || code.includes("\n") ? <CodeBlock lang={lang ?? ""} code={code}/> : <code className="inline">{children as ReactNode}</code>;
      }
    };
  }, []);
  return <div className="md"><ReactMarkdown remarkPlugins={REMARK} components={components}>{body}</ReactMarkdown></div>;
}

/** Solo se vuelve a dibujar si cambia el texto (o si aparecen o desaparecen las acciones). */
export default memo(Markdown, (a, b) => a.text === b.text && !!a.onAction === !!b.onAction && !!a.onGenerateImage === !!b.onGenerateImage);

