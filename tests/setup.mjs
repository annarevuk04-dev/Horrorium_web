// Вчить Node читати код сайту так, як його читає Next.js. Підключається командою npm test перед кожним файлом тестів.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

// Тести не мають торкатися справжньої бази, навіть якщо її адреса є в оболонці: без адреси lib/db.ts до бази не підключається.
delete process.env.DATABASE_URL;

const ROOT = new URL("../", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Позначка для Next.js: окремого пакета для неї в проєкті немає.
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };

    const own = context.parentURL?.startsWith(ROOT.href) && !context.parentURL.includes("/node_modules/");
    if (!own || !/^(@\/|\.\.?\/)/.test(specifier)) return nextResolve(specifier, context);

    const url = specifier.startsWith("@/") ? new URL(specifier.slice(2), ROOT) : new URL(specifier, context.parentURL);
    if (url.pathname.endsWith(".json")) return { ...nextResolve(url.href, context), importAttributes: { type: "json" } };
    const file = [url.href, `${url.href}.ts`, `${url.href}.tsx`].find((href) => existsSync(fileURLToPath(href)));
    return nextResolve(file ?? url.href, context);
  },
});
