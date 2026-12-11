// Convierte fórmulas LaTeX sencillas a texto normal, porque el chat no dibuja LaTeX:
// «$\frac{3}{4}$ de la pizza» se ve como «3/4 de la pizza». No toca los bloques de código ni el dinero («$5»).

const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "n": "ⁿ", "+": "⁺", "-": "⁻" };
const SYMBOLS: [RegExp, string][] = [
  [/\\times/g, "×"], [/\\div/g, "÷"], [/\\cdot/g, "·"], [/\\pm/g, "±"], [/\\leq?/g, "≤"], [/\\geq?/g, "≥"], [/\\neq/g, "≠"],
  [/\\approx/g, "≈"], [/\\pi/g, "π"], [/\\infty/g, "∞"], [/\\degree|\^\{?\\circ\}?/g, "°"], [/\\%/g, "%"], [/\\rightarrow|\\to/g, "→"],
  [/\\alpha/g, "α"], [/\\beta/g, "β"], [/\\theta/g, "θ"], [/\\Delta/g, "Δ"], [/\\sum/g, "Σ"]
];
/** Parece LaTeX (y no dinero): tiene comandos con «\», potencias, llaves o es una expresión corta con operadores. */
const looksLatex = (s: string) => /\\[a-zA-Z]+|\^|_\{|[{}]/.test(s) || /^[\d\s.,+\-*/=()x×÷a-z]+$/i.test(s.trim()) && /[=+\-*/^]|^\s*\d+\s*$/.test(s) && !/^\s*\d+([.,]\d+)?\s*$/.test(s) ;

function group(s: string, i: number): [string, number] {
  // Lee {…} con llaves anidadas desde s[i] === "{"; devuelve el contenido y la posición siguiente.
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}
const wrap = (x: string) => (/^[\w.²³]+$/.test(x) ? x : `(${x})`);

/** Convierte el interior de una fórmula a texto. */
export function latexToText(src: string): string {
  let s = src;
  // \frac{a}{b} y \dfrac / \tfrac (también anidadas)
  for (let guard = 0; guard < 20; guard++) {
    const m = /\\[dt]?frac\s*\{/.exec(s);
    if (!m) break;
    const [a, j] = group(s, m.index + m[0].length - 1);
    const k = s.indexOf("{", j);
    if (k < 0 || s.slice(j, k).trim()) break;
    const [b, end] = group(s, k);
    s = s.slice(0, m.index) + `${wrap(latexToText(a))}/${wrap(latexToText(b))}` + s.slice(end);
  }
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, x: string) => `√(${x})`);
  for (const [re, to] of SYMBOLS) s = s.replace(re, to);
  s = s.replace(/\^\{([0-9n+-]+)\}|\^([0-9n])/g, (_, a?: string, b?: string) => [...(a ?? b ?? "")].map(c => SUP[c] ?? c).join(""));
  s = s.replace(/\^\{([^{}]*)\}/g, "^($1)");
  s = s.replace(/\\(?:text|mathrm|mathbf|textbf|operatorname)\s*\{([^{}]*)\}/g, "$1");
  s = s.replace(/\\left|\\right|\\,|\;|\\!|\\quad/g, " ").replace(/\\([{}$])/g, "$1");
  s = s.replace(/\\[a-zA-Z]+/g, "").replace(/[{}]/g, "");
  return s.replace(/\s+/g, " ").trim();
}

/** Aplica la conversión a un texto en Markdown, fuera de los bloques y fragmentos de código. */
export function plainMath(text: string): string {
  if (!/[$\\]/.test(text)) return text;
  return text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g).map((part, i) => {
    if (i % 2 === 1) return part; // código: se deja igual
    let s = part;
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, (all, x: string) => (looksLatex(x) ? latexToText(x) : all));
    s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, x: string) => latexToText(x));
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, x: string) => latexToText(x));
    s = s.replace(/\$([^$\n]{1,200}?)\$/g, (all, x: string) => (looksLatex(x) && !/^\s|\s$/.test(x) ? latexToText(x) : all));
    // Comandos sueltos fuera de $…$ (el modelo a veces olvida los signos).
    if (/\\(?:[dt]?frac|times|div|cdot|sqrt)\b/.test(s)) s = s.replace(/\\[dt]?frac\s*\{[^{}]*\}\s*\{[^{}]*\}|\\(?:times|div|cdot)\b|\\sqrt\s*\{[^{}]*\}/g, m => latexToText(m));
    return s;
  }).join("");
}
