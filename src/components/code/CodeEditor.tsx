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
function lang(path: string) {
  const ext = path.split(".").pop()?.toLowerCase();
  if (["ino", "c", "h", "cpp", "hpp", "cc", "hh"].includes(ext || "")) return cpp;
  if (ext === "html" || ext === "htm" || ext === "svg" || ext === "xml" || ext === "vue" || ext === "svelte") return html();
  if (ext === "css") return css();
  if (ext === "json") return json();
  if (ext === "md") return markdown();
  if (ext === "ts" || ext === "tsx") return javascript({ typescript: true, jsx: ext === "tsx" });
  if (ext === "js" || ext === "mjs" || ext === "cjs" || ext === "jsx") return javascript({ jsx: ext === "jsx" });
  return [];
}

/** Editor de código profesional (CodeMirror 6): colores, números de línea, buscar/reemplazar (Ctrl+F), autocompletar y diagnósticos. */
export default function CodeEditor({ path, value, onChange, dark, readOnly = false, onProblems }: {
  path: string; value: string; onChange: (v: string) => void; dark: boolean; readOnly?: boolean; onProblems?: (n: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null); const view = useRef<EditorView | null>(null);
  const theme = useRef(new Compartment()); const ro = useRef(new Compartment());
  const cb = useRef(onChange); cb.current = onChange; const pb = useRef(onProblems); pb.current = onProblems;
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
        doc: value,
        extensions: [basicSetup, keymap.of([indentWithTab]), lang(path), lintGutter(), lint, EditorState.tabSize.of(2),
          // En teléfono las líneas largas se doblan para no tener que mover el código de lado a lado.
          ...(typeof window !== "undefined" && window.matchMedia?.("(max-width: 700px)").matches ? [EditorView.lineWrapping] : []),
          theme.current.of(dark ? oneDark : []), ro.current.of(EditorState.readOnly.of(readOnly)),
          EditorView.updateListener.of(u => { if (u.docChanged) cb.current(u.state.doc.toString()); }),
          EditorView.theme({ "&": { height: "100%", fontSize: "13.5px" }, ".cm-scroller": { fontFamily: "ui-monospace, 'Cascadia Code', Consolas, monospace" } })]
      })
    });
    view.current = v;
    return () => { v.destroy(); view.current = null; };
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cambios externos (la IA aplicó cambios, historial…): reemplaza el texto sin recrear el editor.
  useEffect(() => { const v = view.current; if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } }); }, [value]);
  useEffect(() => { view.current?.dispatch({ effects: theme.current.reconfigure(dark ? oneDark : []) }); }, [dark]);
  useEffect(() => { view.current?.dispatch({ effects: ro.current.reconfigure(EditorState.readOnly.of(readOnly)) }); }, [readOnly]);
  return <div className="cm-host" ref={host}/>;
}
