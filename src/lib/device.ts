// Detalles del dispositivo que cambian cómo se usa la app.

/** Teléfono o tableta sin teclado físico: pantalla táctil como puntero principal. */
export const touchFirst = () => typeof window !== "undefined" && !!window.matchMedia?.("(hover: none) and (pointer: coarse)").matches;

/**
 * Enter envía en la computadora (Shift+Enter hace un salto de línea).
 * En el teléfono, Enter hace el salto de línea y se envía con el botón, como en las apps de mensajes.
 */
export const enterSends = (e: { key: string; shiftKey: boolean; nativeEvent: { isComposing?: boolean } }) =>
  e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !touchFirst();
