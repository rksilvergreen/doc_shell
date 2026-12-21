/**
 * home-button-sync — updates the data-show-* attributes on the persisted
 * PageHeader after every View Transition navigation.
 *
 * Because the header uses `transition:persist`, its server-rendered
 * attributes survive across page loads.  This script corrects button
 * visibility based on the current route:
 *
 *   Home page (/)        → only theme + dropdown are present
 *   Folder page (/x/)    → home + dropdown + theme (no doc-specific buttons)
 *   Doc page (/x/y/)     → all data-show-* attributes are present
 *
 * The page type is determined by a `data-page-type` attribute on `<body>`
 * which is set by the page template.  If absent, the script falls back to
 * treating `/` as home and everything else as a doc page.
 */

export {};

const DOC_ATTRS = [
  'data-show-home',
  'data-show-nav',
  'data-show-dropdown',
  'data-show-collapse-all',
  'data-show-sticky',
  'data-show-heading-num',
];

const FOLDER_ATTRS = [
  'data-show-home',
  'data-show-dropdown',
];

function syncHeaderState() {
  const header = document.querySelector('.doc-page-header');
  if (!header) return;

  const pageType = document.body.getAttribute('data-page-type');
  const path = window.location.pathname.replace(/\/+$/, '');
  const isHome = path === '' || path === '/';

  if (pageType === 'folder' || isHome) {
    DOC_ATTRS.forEach(a => header.removeAttribute(a));

    if (!isHome) {
      FOLDER_ATTRS.forEach(a => header.setAttribute(a, ''));
    }
  } else {
    DOC_ATTRS.forEach(a => header.setAttribute(a, ''));
  }

  header.setAttribute('data-show-theme', '');
}

document.addEventListener('astro:page-load', syncHeaderState);
