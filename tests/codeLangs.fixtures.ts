// Proyecto de ejemplo web (el mismo que crea Mon Code) para las pruebas, sin importar Firebase.
export const STARTER_FILES_FOR_TEST: Record<string, string> = {
  "index.html": "<!doctype html>\n<html lang=\"es\"><head><link rel=\"stylesheet\" href=\"style.css\"></head><body><button id=\"boton\">Púlsame</button><script src=\"main.js\"></script></body></html>\n",
  "style.css": "body { margin: 0 }\n",
  "main.js": "const boton = document.getElementById(\"boton\");\nboton.addEventListener(\"click\", () => {});\n"
};
