/**
 * file-explorer — client-side expand/collapse logic for folder items
 * in the file explorer view.
 *
 * Clicking a toggle button reveals or hides the nested children container.
 * Expanded state is persisted per-session via sessionStorage so folders
 * stay open across View Transition navigations.
 */
export {};

const STORAGE_KEY = "doc-shell-expanded-folders";

function getExpanded(): Set<string> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function saveExpanded(set: Set<string>) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    /* noop */
  }
}

function init() {
  const toggles = document.querySelectorAll<HTMLButtonElement>(
    ".doc-explorer-toggle",
  );

  const expanded = getExpanded();

  for (const btn of toggles) {
    const folderPath = btn.getAttribute("data-folder-path") || "";
    const children = btn
      .closest(".doc-explorer-folder-item")
      ?.querySelector<HTMLElement>(".doc-explorer-children");
    if (!children) continue;

    if (expanded.has(folderPath)) {
      btn.setAttribute("aria-expanded", "true");
      children.hidden = false;
    }

    btn.addEventListener("click", () => {
      const isExpanded = btn.getAttribute("aria-expanded") === "true";
      const exp = getExpanded();

      if (isExpanded) {
        btn.setAttribute("aria-expanded", "false");
        children.hidden = true;
        exp.delete(folderPath);
      } else {
        btn.setAttribute("aria-expanded", "true");
        children.hidden = false;
        exp.add(folderPath);
      }

      saveExpanded(exp);
    });
  }
}

document.addEventListener("astro:page-load", init);
