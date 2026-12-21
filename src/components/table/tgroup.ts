/**
 * tgroup.ts — client-side logic for the TGroup component.
 *
 * A delegated click handler on `.doc-tgroup-toggle` collapses or expands
 * the group's rows.  State lives in the DOM: `data-collapsed` on the
 * `doc-tbody.doc-tgroup` element (read by table.css) mirrored by
 * `aria-expanded` on the toggle button.
 *
 * Collapsed rows use `visibility: collapse`, which hides them while keeping
 * their contribution to column widths, so columns don't shift on toggle.
 * Browsers that render `collapse` like `hidden` (leaving a blank gap) get
 * `.doc-no-row-collapse` on <html>, which switches table.css to
 * `display: none`.
 */

const COLLAPSED_GROUP = 'doc-tbody.doc-tgroup[data-collapsed]';

function setCollapsed(group: Element, collapsed: boolean): void {
  group.toggleAttribute('data-collapsed', collapsed);
  group
    .querySelector(':scope > .doc-tgroup-header .doc-tgroup-toggle')
    ?.setAttribute('aria-expanded', String(!collapsed));
}

/**
 * Expand every collapsed group containing `el`, so the element is laid out
 * and can be measured and scrolled to.
 */
export function expandGroupsAround(el: Element): void {
  let group = el.closest(COLLAPSED_GROUP);
  while (group) {
    setCollapsed(group, false);
    group = group.parentElement?.closest(COLLAPSED_GROUP) ?? null;
  }
}

let rowCollapseSupported: boolean | undefined;

/** True when a `visibility: collapse` row takes up no height. */
function supportsRowCollapse(): boolean {
  if (rowCollapseSupported === undefined) {
    const table = document.createElement('table');
    table.style.cssText = 'position:absolute;visibility:hidden;border-spacing:0';
    table.innerHTML = '<tr style="visibility:collapse"><td style="height:20px;padding:0"></td></tr>';
    document.body.appendChild(table);
    rowCollapseSupported = table.offsetHeight < 10;
    table.remove();
  }
  return rowCollapseSupported;
}

function applyRowCollapseFallback(): void {
  document.documentElement.classList.toggle('doc-no-row-collapse', !supportsRowCollapse());
}

document.addEventListener('click', function (e) {
  const toggle = (e.target as Element).closest('.doc-tgroup-toggle');
  const group = toggle?.closest('doc-tbody.doc-tgroup');
  if (group) setCollapsed(group, !group.hasAttribute('data-collapsed'));
});

applyRowCollapseFallback();
// View Transitions replace <html>'s attributes, dropping the class.
document.addEventListener('astro:after-swap', applyRowCollapseFallback);
