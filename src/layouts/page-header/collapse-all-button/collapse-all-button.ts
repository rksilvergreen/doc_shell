/**
 * collapse-all-button — button-side wiring for the collapse-all control.
 *
 * Dispatches `doc-shell:sections-toggle-all` on click so the core module
 * (components/section/section-collapse.ts) applies the change.  Listens for
 * `doc-shell:section-toggle` to keep its icon and label pointing at what
 * the next click will do: "expand all" while any section is collapsed,
 * "collapse all" otherwise.
 */
export {};

let ac: AbortController | undefined;

function init() {
  ac?.abort();
  ac = new AbortController();
  const signal = ac.signal;

  const btn = document.querySelector('.doc-collapse-all-toggle') as HTMLButtonElement | null;
  if (!btn) return;

  function sync() {
    const content = document.querySelector('.doc-content');
    const expand = !!content?.querySelector('.doc-section[data-collapsed]');
    const label = expand ? 'Expand all sections' : 'Collapse all sections';
    btn!.disabled = !content?.querySelector('.doc-section');
    btn!.dataset.action = expand ? 'expand' : 'collapse';
    btn!.title = label;
    btn!.setAttribute('aria-label', label);
  }

  btn.addEventListener('click', function () {
    document.dispatchEvent(new CustomEvent('doc-shell:sections-toggle-all'));
  }, { signal });

  document.addEventListener('doc-shell:section-toggle', sync, { signal });

  sync();
}

document.addEventListener('astro:page-load', init);
