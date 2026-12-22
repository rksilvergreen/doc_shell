import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import type { GraphvizThemeVars } from "./components/graphviz-diagram/graphviz-theme";
import { rowRefDependents } from "./plugins/remark-row-ref.ts";

export type { GraphvizThemeVars };

export type TextDirection = "ltr" | "rtl";

export interface DocShellConfig {
  /**
   * Text direction of the site.  `"rtl"` mirrors the whole shell (sidebar,
   * header, indentation, tables) for right-to-left languages such as Hebrew.
   * It is fixed for the project; there is no runtime toggle.
   * @default "ltr"
   */
  dir?: TextDirection;
  /**
   * Language of the site's content, as a BCP 47 tag (`"en"`, `"he"`, …).
   * Written to `<html lang>`.  Independent of `dir`.
   * @default "en"
   */
  lang?: string;
  graphviz?: {
    themeVars?: {
      light?: Partial<GraphvizThemeVars>;
      dark?: Partial<GraphvizThemeVars>;
    };
  };
}

const GRAPHVIZ_VIRTUAL_ID = "virtual:doc-shell/graphviz-theme";
const GRAPHVIZ_RESOLVED_ID = "\0virtual:doc-shell/graphviz-theme";

const SITE_VIRTUAL_ID = "virtual:doc-shell/site";
const SITE_RESOLVED_ID = "\0virtual:doc-shell/site";

const here = dirname(fileURLToPath(import.meta.url));
const graphvizThemePath = resolve(
  here,
  "components/graphviz-diagram/graphviz-theme.ts",
);

export default function docShell(
  config: DocShellConfig = {},
): AstroIntegration {
  const dir = config.dir ?? "ltr";
  if (dir !== "ltr" && dir !== "rtl") {
    throw new Error(
      `[doc-shell] "dir" must be "ltr" or "rtl", got ${JSON.stringify(dir)}`,
    );
  }
  const lang = config.lang ?? "en";
  if (typeof lang !== "string" || !lang.trim()) {
    throw new Error(
      `[doc-shell] "lang" must be a language tag such as "en" or "he", got ${JSON.stringify(lang)}`,
    );
  }

  const siteSource = [
    `export const dir = ${JSON.stringify(dir)};`,
    `export const lang = ${JSON.stringify(lang.trim())};`,
  ].join("\n");

  const graphvizLightOverrides = JSON.stringify(
    config.graphviz?.themeVars?.light ?? {},
  );
  const graphvizDarkOverrides = JSON.stringify(
    config.graphviz?.themeVars?.dark ?? {},
  );

  const graphvizSource = [
    `import { DEFAULT_GRAPHVIZ_THEME_VARS } from ${JSON.stringify(graphvizThemePath)};`,
    `export const themeVars = {`,
    `  light: { ...DEFAULT_GRAPHVIZ_THEME_VARS.light, ...${graphvizLightOverrides} },`,
    `  dark:  { ...DEFAULT_GRAPHVIZ_THEME_VARS.dark,  ...${graphvizDarkOverrides} },`,
    `};`,
  ].join("\n");

  return {
    name: "doc-shell",
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        updateConfig({
          vite: {
            plugins: [
              {
                name: "doc-shell-virtual-config",
                resolveId(id) {
                  if (id === GRAPHVIZ_VIRTUAL_ID) return GRAPHVIZ_RESOLVED_ID;
                  if (id === SITE_VIRTUAL_ID) return SITE_RESOLVED_ID;
                },
                load(id) {
                  if (id === GRAPHVIZ_RESOLVED_ID) return graphvizSource;
                  if (id === SITE_RESOLVED_ID) return siteSource;
                },
              },
              {
                // A document that copies rows (<TR from>) is compiled from
                // the documents it copies from, which Vite cannot see.
                name: "doc-shell-row-ref-reload",
                hotUpdate({ file, modules }) {
                  const dependents = rowRefDependents(file).flatMap((dependent) => [
                    ...(this.environment.moduleGraph.getModulesByFile(dependent) ?? []),
                  ]);
                  if (dependents.length) return [...modules, ...dependents];
                },
              },
            ],
          },
        });
      },
    },
  };
}
