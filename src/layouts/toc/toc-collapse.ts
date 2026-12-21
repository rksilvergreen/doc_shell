/**
 * toc-collapse — client-side logic for collapsing entries of the TOC sidebar.
 *
 * Delegated click handlers on `.toc-toggle` (the chevron of an entry with
 * subsections) hide or show that entry's subsections; Alt+click applies
 * the new state to every entry nested inside it as well.
 * `.doc-toc-toggle-all` in the toolbar collapses every entry, or expands
 * them all if any is collapsed.
 *
 * State lives in the DOM: `data-collapsed` on the entry's `li.toc-item`
 * (read by toc.css), mirrored by `aria-expanded` on its toggle.
 *
 * This is unrelated to collapsing sections in the document
 * (components/section/section-collapse.ts): neither module reads or writes
 * the other's state.
 *
 * Dispatches `doc-shell:toc-toggle` after any change so toc-active.ts can
 * move the active highlight to an entry that is visible.
 */
export {};

/** Set one entry's state.  Returns true if it changed. */
function write(item: Element, collapsed: boolean): boolean {
  if (item.hasAttribute('data-collapsed') === collapsed) return false;
  item.toggleAttribute('data-collapsed', collapsed);
  item.querySelector(':scope > .toc-toggle')?.setAttribute('aria-expanded', String(!collapsed));
  return true;
}

/** Set the state of every entry with subsections inside `root`. */
function writeAll(root: Element, collapsed: boolean): boolean {
  let changed = false;
  root.querySelectorAll('.toc-toggle').forEach(function (toggle) {
    if (write(toggle.parentElement!, collapsed)) changed = true;
  });
  return changed;
}

/** Point the toolbar button at what it will do next, and announce the change. */
function afterChange(toc: Element): void {
  const button = toc.querySelector<HTMLElement>('.doc-toc-toggle-all');
  if (button) {
    const expand = toc.querySelector('.toc-item[data-collapsed]') !== null;
    const label = expand ? 'Expand all contents entries' : 'Collapse all contents entries';
    button.dataset.action = expand ? 'expand' : 'collapse';
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  document.dispatchEvent(new CustomEvent('doc-shell:toc-toggle'));
}

document.addEventListener('click', function (e) {
  const control = (e.target as Element).closest('.toc-toggle, .doc-toc-toggle-all');
  const toc = control?.closest('.doc-toc');
  if (!control || !toc) return;

  let changed: boolean;
  if (control.matches('.doc-toc-toggle-all')) {
    changed = writeAll(toc, control.getAttribute('data-action') !== 'expand');
  } else {
    const item = control.parentElement!;
    const collapsed = !item.hasAttribute('data-collapsed');
    changed = write(item, collapsed);
    if (e.altKey && writeAll(item, collapsed)) changed = true;
  }
  if (changed) afterChange(toc);
});
