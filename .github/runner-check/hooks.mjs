export async function resolve(spec, ctx, next) {
  if (spec === "vitest") return { url: new URL("./vitest.mjs", import.meta.url).href, shortCircuit: true };
  try { return await next(spec, ctx); } catch (e) {
    if (spec.endsWith(".js")) return next(spec.slice(0, -3) + ".ts", ctx);
    if (spec.startsWith(".")) return next(spec + ".ts", ctx);
    throw e;
  }
}
