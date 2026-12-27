/** Lets a test import the site's own modules the way the site writes them. */
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, URL } from "node:url";

const SOURCE = new URL("../../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), SOURCE)
      : specifier.startsWith(".") && context.parentURL?.startsWith(SOURCE.href)
        ? new URL(specifier, context.parentURL)
        : null;
    if (!base) return next(specifier, context);
    const found = [base, new URL(`${base.href}.ts`)].find((url) => /\.\w+$/u.test(url.pathname) && existsSync(url));
    return found ? { url: found.href, shortCircuit: true } : next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(SOURCE.href) || !url.endsWith(".json")) return next(url, context);
    const source = `export default ${readFileSync(fileURLToPath(url), "utf8")}`;
    return { format: "module", source, shortCircuit: true };
  },
});
