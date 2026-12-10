// Résolution pour `node --test` : alias « @/ » de tsconfig et imports TypeScript sans extension.
const SRC = new URL("../src/", import.meta.url);
const EXTENSIONS = [".ts", ".tsx", "/index.ts"];

export async function resolve(specifier, context, nextResolve) {
  const isAlias = specifier.startsWith("@/");
  const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
  if ((isAlias || isRelative) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
    const base = isAlias ? new URL(specifier.slice(2), SRC).href : new URL(specifier, context.parentURL).href;
    for (const extension of EXTENSIONS) {
      try {
        return await nextResolve(base + extension, context);
      } catch {
        // essayer l'extension suivante
      }
    }
  }
  return nextResolve(specifier, context);
}
