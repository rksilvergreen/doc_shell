/**
 * document-dropdown — open/close logic, folder expand/collapse, keyboard
 * navigation, click-outside dismissal, and label sync for the header
 * document dropdown.
 *
 * Because the header uses transition:persist, the dropdown DOM survives
 * across View Transition navigations.  On each page load, syncLabel()
 * reads the current URL path to determine which document is active and
 * updates the trigger label + menu .is-active class accordingly.
 *
 * When the dropdown opens, all folders are reset: only folders on the
 * ancestor path of the active item are expanded; everything else is
 * collapsed.  Users can manually toggle folders while the menu is open.
 */
export {};

/**
 * Read the current URL to determine which document is active, update the
 * trigger label text, and mark the matching menu item with `.is-active`.
 */
function syncLabel() {
  const trigger = document.getElementById('doc-dropdown-trigger');
  const menu = document.getElementById('doc-dropdown-menu');
  if (!trigger || !menu) return;

  trigger.setAttribute('aria-expanded', 'false');
  menu.classList.remove('is-open');

  const path = window.location.pathname.replace(/\/+$/, '');
  const currentSlug = path.split('/').filter(Boolean).join('/');

  const items = menu.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]');
  let matchedTitle = '';
  items.forEach((a) => {
    const itemSlug = a.getAttribute('data-slug') || '';
    const active = itemSlug === currentSlug;
    a.classList.toggle('is-active', active);
    if (active) matchedTitle = a.textContent?.trim() || '';
  });

  const label = trigger.querySelector('.doc-dropdown-label');
  if (label) {
    label.textContent = matchedTitle || trigger.getAttribute('data-site-title') || 'Documents';
  }
}

/**
 * Compute all prefix paths for a slug, including the slug itself.
 * e.g. "guides/advanced/setup" → {"guides", "guides/advanced", "guides/advanced/setup"}
 */
function getAncestorPaths(slug: string): Set<string> {
  if (!slug) return new Set();
  const segments = slug.split('/');
  const paths = new Set<string>();
  for (let i = 1; i <= segments.length; i++) {
    paths.add(segments.slice(0, i).join('/'));
  }
  return paths;
}

/**
 * Return only the [role="menuitem"] links that are currently visible
 * (i.e. not inside a hidden .doc-dropdown-children container).
 */
function getVisibleMenuItems(menu: HTMLElement): HTMLAnchorElement[] {
  return Array.from(
    menu.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]'),
  ).filter((el) => {
    let container = el.closest('.doc-dropdown-children') as HTMLElement | null;
    while (container) {
      if (container.hidden) return false;
      container = container.parentElement?.closest('.doc-dropdown-children') as HTMLElement | null;
    }
    return true;
  });
}

/** Wire up open/close, keyboard navigation, and click-outside dismissal. */
function initDropdown(signal: AbortSignal) {
  const trigger = document.getElementById('doc-dropdown-trigger');
  const menu = document.getElementById('doc-dropdown-menu');
  if (!trigger || !menu) return;

  syncLabel();

  function getCurrentSlug(): string {
    const p = window.location.pathname.replace(/\/+$/, '');
    return p.split('/').filter(Boolean).join('/');
  }

  /** Collapse all folders, then expand only ancestors of the active item. */
  function resetFolders() {
    const expandPaths = getAncestorPaths(getCurrentSlug());
    const toggles = menu!.querySelectorAll<HTMLButtonElement>('.doc-dropdown-toggle');

    for (const btn of toggles) {
      const folderPath = btn.getAttribute('data-folder-path') || '';
      const children = btn
        .closest('.doc-dropdown-folder-item')
        ?.querySelector<HTMLElement>('.doc-dropdown-children');
      if (!children) continue;

      const shouldExpand = expandPaths.has(folderPath);
      btn.setAttribute('aria-expanded', shouldExpand ? 'true' : 'false');
      children.hidden = !shouldExpand;
    }
  }

  function open() {
    resetFolders();
    trigger!.setAttribute('aria-expanded', 'true');
    menu!.classList.add('is-open');

    const active = menu!.querySelector<HTMLAnchorElement>('[role="menuitem"].is-active');
    const target = active || menu!.querySelector<HTMLAnchorElement>('[role="menuitem"]');
    target?.focus();
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function close() {
    trigger!.setAttribute('aria-expanded', 'false');
    menu!.classList.remove('is-open');
  }

  function toggle() {
    trigger!.getAttribute('aria-expanded') === 'true' ? close() : open();
  }

  trigger.addEventListener('click', toggle, { signal });

  /* Folder toggle buttons (delegated) */
  menu.addEventListener('click', function (e) {
    const toggleBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('.doc-dropdown-toggle');
    if (!toggleBtn) return;

    const children = toggleBtn
      .closest('.doc-dropdown-folder-item')
      ?.querySelector<HTMLElement>('.doc-dropdown-children');
    if (!children) return;

    const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    toggleBtn.setAttribute('aria-expanded', isExpanded ? 'false' : 'true');
    children.hidden = isExpanded;
  }, { signal });

  /* Click outside → close */
  document.addEventListener('click', function (e) {
    if (!(e.target as HTMLElement).closest('#doc-dropdown')) close();
  }, { signal });

  /* Escape → close */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  }, { signal });

  /* Arrow key navigation (only over visible items) */
  menu.addEventListener('keydown', function (e) {
    const items = getVisibleMenuItems(menu!);
    const idx = items.indexOf(document.activeElement as HTMLAnchorElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    }
  }, { signal });
}

let ac: AbortController | undefined;
document.addEventListener('astro:page-load', function () {
  ac?.abort();
  ac = new AbortController();
  initDropdown(ac.signal);
});
