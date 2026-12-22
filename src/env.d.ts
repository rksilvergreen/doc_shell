/// <reference types="astro/client" />

declare module "virtual:doc-shell/graphviz-theme" {
  import type { GraphvizThemeVars } from "./components/graphviz-diagram/graphviz-theme";
  export const themeVars: Record<"light" | "dark", GraphvizThemeVars>;
}

/** Site-wide settings from the `docShell()` integration options. */
declare module "virtual:doc-shell/site" {
  export const dir: "ltr" | "rtl";
  export const lang: string;
}
