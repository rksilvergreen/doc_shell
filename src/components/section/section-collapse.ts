/**
 * section-collapse — client-side logic for collapsing document sections.
 *
 * Delegated click handlers on `.section-toggle` (the chevron) and
 * `.section-more` (the "…" marker) collapse or expand the section they
 * belong to.  Alt+click applies the new state to every section nested
 * inside it as well.
 *
 * State lives in one place: `data-collapsed` on the `section.doc-section`
 * element (read by section.css), mirrored by `aria-expanded` on the toggle.
 * The section's content nodes are never touched, so anything that clones
 * them, such as the hover previews, gets the content as authored.
 *
 * This is unrelated to collapsing entries in the TOC sidebar
 * (toc/toc-collapse.ts): neither module reads or writes the other's state.
 *
 * Events:
 *   - Listens for `doc-shell:sections-toggle-all` → collapses every section,
 *     or expands them all if any is collapsed (collapse-all button)
 *   - Dispatches `doc-shell:section-toggle` after any change → sticky
 *     headings re-measure, the collapse-all button syncs
 */

export const SECTION_TOGGLE_EVENT = 'doc-shell:section-toggle';
export const SECTIONS_TOGGLE_ALL_EVENT = 'doc-shell:sections-toggle-all';

const SECTION = '.doc-section';
const COLLAPSED_SECTION = '.doc-section[data-collapsed]';

/** Set one section's state.  Returns true if it changed. */
function write(section: Element, collapsed: boolean): boolean {
  if (section.hasAttribute('data-collapsed') === collapsed) return false;
  section.toggleAttribute('data-collapsed', collapsed);
  section
    .querySelector(':scope > .section-heading > .section-toggle')
    ?.setAttribute('aria-expanded', String(!collapsed));
  return true;
}

/** Set the state of several sections.  Returns true if any changed. */
function writeAll(sections: Iterable<Element>, collapsed: boolean): boolean {
  let changed = false;
  for (const section of sections) {
    if (write(section, collapsed)) changed = true;
  }
  return changed;
}

function notify(): void {
  document.dispatchEvent(new CustomEvent(SECTION_TOGGLE_EVENT));
}

/**
 * The highest position in the viewport at which a section's heading is in
 * view: the sticky slot of its level, or the bottom edge of the page
 * header when sticky headings are off.
 */
function topmostVisibleY(section: Element): number {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const heading = section.querySelector(':scope > .section-heading');
  if (root.classList.contains('sticky-on') && heading && /^H[1-6]$/.test(heading.tagName)) {
    const slot = parseFloat(style.getPropertyValue('--sticky-h' + heading.tagName.charAt(1)));
    if (!isNaN(slot)) return slot * parseFloat(style.fontSize);
  }
  return parseFloat(style.getPropertyValue('--doc-header-height')) || 0;
}

/**
 * Run `change` and then scroll so the reader does not lose their place:
 * `anchor` stays where it was in the viewport, or goes to `top` when one
 * is given.  The section's own box is measured rather than its heading,
 * because a stuck heading reports where it is stuck, not where the section
 * starts.
 *
 * A collapsed section has no content for its heading to stick over, so if
 * it starts above the viewport it is brought down to where its heading
 * shows.  If the change hid `anchor` inside a collapsed ancestor, that
 * ancestor is shown in its place.
 */
function keepInPlace(
  anchor: Element,
  change: () => boolean,
  top = anchor.getBoundingClientRect().top,
): void {
  const before = top;
  if (!change()) return;

  let target = anchor;
  let ancestor = anchor.parentElement?.closest(COLLAPSED_SECTION);
  while (ancestor) {
    target = ancestor;
    ancestor = ancestor.parentElement?.closest(COLLAPSED_SECTION);
  }

  let wanted = target === anchor ? before : -Infinity;
  if (target.hasAttribute('data-collapsed')) {
    wanted = Math.max(wanted, topmostVisibleY(target));
  }

  const delta = target.getBoundingClientRect().top - wanted;
  if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: 'instant' });

  notify();
}

/**
 * Collapse or expand a section.  With `deep`, every section nested inside
 * it gets the same state.
 */
export function setSectionCollapsed(section: Element, collapsed: boolean, deep = false): void {
  keepInPlace(section, function () {
    const changed = write(section, collapsed);
    return deep ? writeAll(section.querySelectorAll(SECTION), collapsed) || changed : changed;
  });
}

/**
 * Expand every collapsed section containing `el`, and `el` itself if it is
 * a collapsed section, so the element is laid out and can be measured and
 * scrolled to.  The caller does the scrolling.
 */
export function expandSectionsAround(el: Element): void {
  let changed = false;
  let section = el.closest(COLLAPSED_SECTION);
  while (section) {
    if (write(section, false)) changed = true;
    section = section.parentElement?.closest(COLLAPSED_SECTION) ?? null;
  }
  if (changed) notify();
}

/**
 * The section the reader is in: the last one whose heading has reached the
 * bottom of the sticky heading stack (or of the page header), or the first
 * section when none has.  Sections hidden inside a collapsed one are skipped.
 */
function currentSection(root: Element): Element | null {
  const stackBottom = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--table-sticky-top'),
  ) || 0;
  const line = stackBottom + 8;

  let current: Element | null = null;
  for (const section of root.querySelectorAll(SECTION)) {
    if (section.parentElement?.closest(COLLAPSED_SECTION)) continue;
    const heading = section.querySelector(':scope > .section-heading');
    if (!heading) continue;
    if (heading.getBoundingClientRect().top > line) {
      current ??= section;
      break;
    }
    current = section;
  }
  return current;
}

/**
 * Note the reader's place in the document.  The returned function gives
 * the scroll position that shows that place again, which differs from the
 * one noted if sections above it were expanded or collapsed in between.
 */
export function rememberPlace(): () => number {
  const root = document.querySelector('.doc-content');
  const anchor = root && currentSection(root);
  if (!anchor) {
    const y = window.scrollY;
    return () => y;
  }
  const top = anchor.getBoundingClientRect().top;
  return () => window.scrollY + anchor.getBoundingClientRect().top - top;
}

document.addEventListener('click', function (e) {
  const control = (e.target as Element).closest('.section-toggle, .section-more');
  const section = control?.closest(SECTION);
  if (!section || !section.closest('.doc-content')) return;
  setSectionCollapsed(section, !section.hasAttribute('data-collapsed'), e.altKey);
});

/**
 * Where the reader was when they last collapsed everything, so that
 * expanding everything straight afterwards puts them back there.
 */
let returnTo: { section: Element; top: number; scrollY: number } | null = null;

document.addEventListener(SECTIONS_TOGGLE_ALL_EVENT, function () {
  const root = document.querySelector('.doc-content');
  if (!root) return;
  const sections = root.querySelectorAll(SECTION);
  const collapse = !root.querySelector(COLLAPSED_SECTION);

  const back = collapse ? null : returnTo;
  returnTo = null;
  if (back && root.contains(back.section) && Math.abs(window.scrollY - back.scrollY) < 2) {
    keepInPlace(back.section, () => writeAll(sections, false), back.top);
    return;
  }

  const anchor = currentSection(root);
  if (!anchor) return;
  const top = anchor.getBoundingClientRect().top;
  keepInPlace(anchor, () => writeAll(sections, collapse));
  if (collapse) returnTo = { section: anchor, top, scrollY: window.scrollY };
});
