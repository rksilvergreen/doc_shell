/**
 * toc-active — highlights the current section in the TOC sidebar as the user
 * scrolls.
 *
 * Non-sticky mode: finds the last heading whose top edge has crossed above
 * 100 px from the viewport top (or the last visible heading if scrolled to the
 * very bottom).
 *
 * Sticky mode: highlights the deepest heading in the active sticky chain
 * (has .sticky-active but not .sticky-departing).  Updates are driven by the
 * "doc-shell:sticky-update" custom event dispatched by sticky-headers.ts so
 * that TOC state is always in sync with the sticky header classes.
 *
 * A section hidden inside a collapsed section of the document is never the
 * active one.  The "doc-shell:section-toggle" event from section-collapse.ts
 * re-runs this after sections are collapsed or expanded.
 *
 * The matching TOC link receives .is-active and is scrolled into view within
 * the sidebar when it falls outside the visible area.  When that link is
 * hidden inside a collapsed TOC entry, the entry that hides it is marked
 * instead; the entry is not opened.  The "doc-shell:toc-toggle" event from
 * toc-collapse.ts re-runs this after entries are collapsed or expanded.
 */
export {};

let ac: AbortController | undefined;

function init() {
  ac?.abort();
  ac = new AbortController();
  const signal = ac.signal;

  const toc = document.querySelector('.doc-toc');
  const content = document.querySelector('.doc-content');
  if (!toc || !content) return;

  const links = toc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]');
  const headings: { id: string; el: HTMLElement; a: HTMLAnchorElement }[] = [];

  links.forEach(function (a) {
    const id = a.getAttribute('href')!.slice(1);
    const el = document.getElementById(id);
    if (el) headings.push({ id, el, a });
  });

  /** Resolve the section heading element for a TOC entry. */
  function getHeading(entry: (typeof headings)[number]): HTMLElement | null {
    return entry.el.querySelector(':scope > .section-heading') || entry.el;
  }

  /** True when the entry's section is hidden inside a collapsed section of the document. */
  function isHidden(entry: (typeof headings)[number]): boolean {
    return !!entry.el.parentElement?.closest('.doc-section[data-collapsed]');
  }

  /**
   * The link to highlight for an entry: its own, or, when that is hidden
   * inside collapsed TOC entries, the link of the outermost one hiding it.
   */
  function visibleLink(a: HTMLAnchorElement): HTMLAnchorElement {
    let link = a;
    let hiding = a.closest('li')?.parentElement?.closest('li[data-collapsed]');
    while (hiding) {
      link = hiding.querySelector<HTMLAnchorElement>(':scope > a') ?? link;
      hiding = hiding.parentElement?.closest('li[data-collapsed]');
    }
    return link;
  }

  /**
   * Determine which TOC entry is "active" and apply `.is-active` to its
   * link.  In sticky mode, the deepest non-departing sticky heading wins.
   * In normal mode, the last heading past the 100px threshold wins.
   * When at the very bottom of the page, the last visible heading wins.
   */
  function updateActive() {
    let active: (typeof headings)[number] | null = null;
    const stickyOn = document.documentElement.classList.contains('sticky-on');

    if (stickyOn) {
      for (let i = headings.length - 1; i >= 0; i--) {
        const h = getHeading(headings[i]);
        if (h && h.classList.contains('sticky-active') && !h.classList.contains('sticky-departing')) {
          active = headings[i];
          break;
        }
      }
    } else {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 5;
      const threshold = atBottom ? window.innerHeight : 100;
      for (let i = headings.length - 1; i >= 0; i--) {
        if (!isHidden(headings[i]) && headings[i].el.getBoundingClientRect().top <= threshold) {
          active = headings[i];
          break;
        }
      }
    }

    if (!active && headings.length) active = headings[0];
    links.forEach(function (a) { a.classList.remove('is-active'); });
    if (active) {
      const link = visibleLink(active.a);
      link.classList.add('is-active');
      const tocEl = toc as HTMLElement;
      const linkRect = link.getBoundingClientRect();
      const tocRect = tocEl.getBoundingClientRect();
      const toolbar = tocEl.querySelector('.doc-toc-toolbar');
      const tocTop = toolbar ? toolbar.getBoundingClientRect().bottom : tocRect.top;
      if (linkRect.bottom > tocRect.bottom - 20 || linkRect.top < tocTop + 20) {
        link.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }

  window.addEventListener('scroll', updateActive, { passive: true, signal });
  window.addEventListener('resize', updateActive, { signal });
  document.addEventListener('doc-shell:sticky-update', updateActive, { signal });
  document.addEventListener('doc-shell:toc-toggle', updateActive, { signal });
  document.addEventListener('doc-shell:section-toggle', updateActive, { signal });
  updateActive();
}

document.addEventListener('astro:page-load', init);
