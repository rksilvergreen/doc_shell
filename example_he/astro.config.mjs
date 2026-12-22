import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { remarkSectionLevel } from 'doc-shell/plugins/remark-section-level';
import { remarkRowRef } from 'doc-shell/plugins/remark-row-ref';
import docShell from 'doc-shell/integration';

export default defineConfig({
  integrations: [
    mdx({ remarkPlugins: [remarkSectionLevel, remarkRowRef] }),
    // A Hebrew site: laid out right to left, with <html lang="he">.
    docShell({ dir: 'rtl', lang: 'he' }),
  ],
});
