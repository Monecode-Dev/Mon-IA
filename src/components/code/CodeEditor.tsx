import { useEffect, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { StreamLanguage } from "@codemirror/language";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";
import { syntaxProblems } from "../../lib/codeProjects";
import { keepShape, toLF } from "../../lib/projectFiles";

const cpp = StreamLanguage.define({
  startState: () => ({ blockComment: false }),
  token(stream, state) {
    if (state.blockComment) { if (stream.skipTo("*/")) { stream.match("*/"); state.blockComment = false; } else stream.skipToEnd(); return "comment"; }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) { stream.skipToEnd(); return "comment"; }
    if (stream.match("/*")) { state.blockComment = true; return "comment"; }
    if (stream.match(/"(?:\\.|[^"\\])*"?/)) return "string";
    if (stream.match(/'(?:\\.|[^'\\])*'?/)) return "string";
    if (stream.match(/#\s*[a-zA-Z_]+/)) return "meta";
    if (stream.match(/\b(?:void|bool|byte|char|short|int|long|float|double|unsigned|signed|const|volatile|static|extern|return|if|else|for|while|do|switch|case|break|continue|default|struct|class|enum|typedef|sizeof|true|false|nullptr|include|define)\b/)) return "keyword";
    if (stream.match(/\b(?:HIGH|LOW|INPUT|OUTPUT|INPUT_PULLUP|LED_BUILTIN|A[0-5]|Serial|Servo)\b/)) return "atom";
    if (stream.match(/\b\d+(?:\.\d+)?(?:[uUlLfF]+)?\b/)) return "number";
    if (stream.match(/[A-Za-z_][A-Za-z0-9_]*/)) return "variableName";
    if (stream.match(/[+*/%=&|!<>^~?:-]+/)) return "operator";
    stream.next(); return null;
  }
});
/** Colores sencillos para otros lenguajes (Python, Rust, Go, Java, C#…): comentarios, textos, números y palabras clave. */
function simple(keywords: string, opts: { line?: string[]; block?: [string, string]; atoms?: string; triple?: boolean; charQuote?: boolean } = {}) {
  const kw = new RegExp(`^(?:${keywords.trim().split(/\s+/).join("|")})\\b`);
  const at = opts.atoms ? new RegExp(`^(?:${opts.atoms.trim().split(/\s+/).join("|")})\\b`) : null;
  const line = opts.line ?? ["//"]; const block = opts.block;
  return StreamLanguage.define<{ inBlock: boolean; triple: string }>({
    startState: () => ({ inBlock: false, triple: "" }),
    token(stream, state) {
      if (state.triple) { while (!stream.eol()) { if (stream.match(state.triple)) { state.triple = ""; break; } stream.next(); } return "string"; }
      if (state.inBlock && block) { if (stream.skipTo(block[1])) { stream.match(block[1]); state.inBlock = false; } else stream.skipToEnd(); return "comment"; }
      if (stream.eatSpace()) return null;
      for (const l of line) if (stream.match(l)) { stream.skipToEnd(); return "comment"; }
      if (block && stream.match(block[0])) { state.inBlock = true; return "comment"; }
      if (opts.triple) for (const q of ['"""', "'''"]) if (stream.match(q)) { state.triple = q; return "string"; }
      if (stream.match(/^[rbfu]{0,2}"(?:\\.|[^"\\])*"?/i) || stream.match(opts.charQuote ? /^'(?:\\.|[^'\\]){1,4}'/ : /^'(?:\\.|[^'\\])*'?/) || stream.match(/^`[^`]*`?/)) return "string";
      if (stream.match(/^#!?\[[^\]]*\]/)) return "meta";
      if (stream.match(/^@[A-Za-z_]\w*/)) return "meta";
      if (stream.match(/^0x[0-9a-f_]+|^\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?[a-z0-9]*/i)) return "number";
      if (stream.match(kw)) return "keyword";
      if (at && stream.match(at)) return "atom";
      if (stream.match(/^[A-Z][A-Za-z0-9_]*/)) return "typeName";
      if (stream.match(/^[a-z_][A-Za-z0-9_]*(?=\s*\()/)) return "variableName";
      if (stream.match(/^[A-Za-z_$][\w$]*/)) return "variableName";
      if (stream.match(/^[+\-*/%=&|!<>^~?:.]+/)) return "operator";
      stream.next(); return null;
    }
  });
}
const LANGS_CM: Record<string, ReturnType<typeof simple>> = {
  py: simple("def class return if elif else for while in not and or is import from as with try except finally raise pass break continue lambda yield global nonlocal async await del assert match case", { line: ["#"], atoms: "True False None self", triple: true }),
  rs: simple("fn let mut const static struct enum impl trait pub use mod crate super self Self as match if else loop while for in return break continue where move ref type unsafe async await dyn", { charQuote: true, block: ["/*", "*/"], atoms: "true false None Some Ok Err" }),
  go: simple("package import func var const type struct interface map chan go defer select switch case default if else for range return break continue fallthrough goto", { charQuote: true, block: ["/*", "*/"], atoms: "true false nil iota" }),
  java: simple("public private protected class interface enum extends implements static final void new return if else for while do switch case default break continue try catch finally throw throws import package this super abstract synchronized var record instanceof", { charQuote: true, block: ["/*", "*/"], atoms: "true false null" }),
  cs: simple("using namespace public private protected internal class struct interface enum static readonly void new return if else for foreach while do switch case default break continue try catch finally throw var async await this base override virtual abstract sealed get set in out ref", { charQuote: true, block: ["/*", "*/"], atoms: "true false null" }),
  kt: simple("fun val var class object interface data sealed open override private public internal return if else when for while do in is as try catch finally throw import package this super companion", { charQuote: true, block: ["/*", "*/"], atoms: "true false null" }),
  swift: simple("func let var class struct enum protocol extension return if else guard for while repeat in switch case default break continue import self throws try catch do", { block: ["/*", "*/"], atoms: "true false nil" }),
  dart: simple("void var final const class extends implements with return if else for while do switch case default break continue try catch finally throw import async await new this super", { block: ["/*", "*/"], atoms: "true false null" }),
  rb: simple("def end class module return if elsif else unless for while until in do begin rescue ensure yield require require_relative then case when and or not self", { line: ["#"], atoms: "true false nil" }),
  lua: simple("function local end return if then elseif else for while do repeat until in and or not break", { line: ["--"], atoms: "true false nil" }),
  sh: simple("if then else elif fi for while do done case esac in function return local export echo set exit", { line: ["#"] }),
  php: simple("function class return if else elseif foreach for while do switch case default break continue echo new public private protected static use namespace require_once include try catch throw", { line: ["//", "#"], block: ["/*", "*/"], atoms: "true false null" }),
  hs: simple("module where import data type newtype class instance let in case of if then else do deriving", { line: ["--"], block: ["{-", "-}"], atoms: "True False Nothing Just" }),
  toml: simple("x_never_x", { line: ["#", ";"], atoms: "true false" })
};
LANGS_CM.ini = LANGS_CM.toml; LANGS_CM.kts = LANGS_CM.kt; LANGS_CM.yml = LANGS_CM.yaml = LANGS_CM.toml;
function lang(path: string) {
  const ext = path.split(".").pop()?.toLowerCase();
  if (["ino", "c", "h", "cpp", "hpp", "cc", "hh", "cxx"].includes(ext || "")) return cpp;
  if (ext && LANGS_CM[ext]) return LANGS_CM[ext];
  if (ext === "html" || ext === "htm" || ext === "svg" || ext === "xml" || ext === "vue" || ext === "svelte") return html();
  if (ext === "css") return css();
  if (ext === "json") return json();
  if (ext === "md") return markdown();
  if (ext === "ts" || ext === "tsx") return javascript({ typescript: true, jsx: ext === "tsx" });
  if (ext === "js" || ext === "mjs" || ext === "cjs" || ext === "jsx") return javascript({ jsx: ext === "jsx" });
  return [];
}

/** Editor de código profesional (CodeMirror 6): colores, números de línea, buscar/reemplazar (Ctrl+F), autocompletar y diagnósticos. */
export default function CodeEditor({ path, value, onChange, dark, readOnly = false, onProblems, jump }: {
  path: string; value: string; onChange: (v: string) => void; dark: boolean; readOnly?: boolean; onProblems?: (n: number) => void;
  /** Salta a una línea (cambia `key` para repetir el salto a la misma línea). */
  jump?: { line: number; key: number };
}) {
  const host = useRef<HTMLDivElement>(null); const view = useRef<EditorView | null>(null);
  const theme = useRef(new Compartment()); const ro = useRef(new Compartment());
  const cb = useRef(onChange); cb.current = onChange; const pb = useRef(onProblems); pb.current = onProblems;
  // El editor trabaja con saltos LF; al guardar se devuelve con la forma del archivo original (CRLF, BOM, salto final).
  const latest = useRef(value); latest.current = value;
  useEffect(() => {
    if (!host.current) return;
    const lint = linter(v => {
      const doc = v.state.doc; const out: Diagnostic[] = syntaxProblems(path, doc.toString()).map(p => {
        const line = doc.line(Math.min(Math.max(p.line, 1), doc.lines)); return { from: line.from, to: line.to, severity: "error", message: p.message };
      });
      pb.current?.(out.length); return out;
    }, { delay: 600 });
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: toLF(value),
        extensions: [basicSetup, keymap.of([indentWithTab]), lang(path), lintGutter(), lint, EditorState.tabSize.of(2),
          // En teléfono las líneas largas se doblan para no tener que mover el código de lado a lado.
          ...(typeof window !== "undefined" && window.matchMedia?.("(max-width: 700px)").matches ? [EditorView.lineWrapping] : []),
          theme.current.of(dark ? oneDark : []), ro.current.of(EditorState.readOnly.of(readOnly)),
          EditorView.updateListener.of(u => { if (u.docChanged) { const next = keepShape(latest.current, u.state.doc.toString()); if (next !== latest.current) cb.current(next); } }),
          EditorView.theme({ "&": { height: "100%", fontSize: "13.5px" }, ".cm-scroller": { fontFamily: "ui-monospace, 'Cascadia Code', Consolas, monospace" } })]
      })
    });
    view.current = v;
    return () => { v.destroy(); view.current = null; };
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cambios externos (la IA aplicó cambios, historial…): reemplaza el texto sin recrear el editor.
  useEffect(() => { const v = view.current; const lf = toLF(value); if (v && v.state.doc.toString() !== lf) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: lf } }); }, [value]);
  useEffect(() => { view.current?.dispatch({ effects: theme.current.reconfigure(dark ? oneDark : []) }); }, [dark]);
  useEffect(() => { view.current?.dispatch({ effects: ro.current.reconfigure(EditorState.readOnly.of(readOnly)) }); }, [readOnly]);
  useEffect(() => {
    const v = view.current; if (!v || !jump) return;
    const line = v.state.doc.line(Math.min(Math.max(1, jump.line), v.state.doc.lines));
    v.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: "start", yMargin: 40 }) }); v.focus();
  }, [jump?.key, jump?.line, path]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="cm-host" ref={host}/>;
}
