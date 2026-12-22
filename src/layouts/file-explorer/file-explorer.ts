/**
 * file-explorer — client-side expand/collapse logic for folder items
 * in the file explorer view.
 *
 * Clicking a toggle button reveals or hides the nested children container.
 * Expanded state is persisted per-session via sessionStorage so folders
 * stay open across View Transition navigations.
 */
import { isRtl } from "../../utils/direction";

const STORAGE_KEY = "doc-shell-expanded-folders";
const SPLIT_KEY = "doc-shell-explorer-split";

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

  initResize();
}

/* ═══════════════════════════════════════════════════════════════════════════
   Column resize
   ═══════════════════════════════════════════════════════════════════════════ */

function getStoredSplit(): number | null {
  try {
    const raw = sessionStorage.getItem(SPLIT_KEY);
    return raw ? parseFloat(raw) : null;
  } catch {
    return null;
  }
}

function saveSplit(ratio: number) {
  try {
    sessionStorage.setItem(SPLIT_KEY, String(ratio));
  } catch {
    /* noop */
  }
}

function initResize() {
  const explorer = document.querySelector<HTMLElement>(".doc-file-explorer");
  if (!explorer) return;

  const list = explorer.querySelector<HTMLElement>(
    '.doc-explorer-list[data-depth="0"]',
  );
  if (!list) return;

  const storedSplit = getStoredSplit();
  if (storedSplit !== null) {
    explorer.style.setProperty("--doc-explorer-split", `${storedSplit}%`);
  }

  /* Remove any stale handle left from a previous View-Transition morph */
  list.querySelector(".doc-explorer-col-handle")?.remove();

  const handle = document.createElement("div");
  handle.className = "doc-explorer-col-handle";
  handle.setAttribute("aria-hidden", "true");
  list.appendChild(handle);

  /* The name column ends where the description column begins: at its right
     edge, or at its left edge in a right-to-left site.  Dragging the handle
     that way widens the name column. */
  const rtl = isRtl();
  const growDir = rtl ? -1 : 1;

  /** Place the handle at the end edge of the first name element. */
  function positionHandle() {
    const firstTextArea = list!.querySelector(".doc-explorer-text-area");
    if (!firstTextArea) return;
    const nameEl = firstTextArea.querySelector(".doc-explorer-name");
    if (!nameEl) return;
    const listRect = list!.getBoundingClientRect();
    const nameRect = nameEl.getBoundingClientRect();
    const nameEnd = rtl ? nameRect.left : nameRect.right;
    handle.style.left = `${nameEnd - listRect.left}px`;
  }

  positionHandle();
  window.addEventListener("resize", positionHandle);

  handle.addEventListener("mousedown", (e) => {
    e.preventDefault();
    e.stopPropagation();

    const firstTextArea = list!.querySelector(
      ".doc-explorer-text-area",
    ) as HTMLElement;
    if (!firstTextArea) return;

    const textAreaWidth = firstTextArea.getBoundingClientRect().width;
    const nameEl = firstTextArea.querySelector(
      ".doc-explorer-name",
    ) as HTMLElement;
    const currentNameWidth = nameEl
      ? nameEl.getBoundingClientRect().width
      : textAreaWidth * 0.5;
    const startX = e.clientX;

    handle.classList.add("is-dragging");

    function onMouseMove(ev: MouseEvent) {
      const dx = growDir * (ev.clientX - startX);
      const newNameWidth = currentNameWidth + dx;
      const ratio = Math.max(
        15,
        Math.min(85, (newNameWidth / textAreaWidth) * 100),
      );
      explorer!.style.setProperty("--doc-explorer-split", `${ratio}%`);
      requestAnimationFrame(positionHandle);
    }

    function onMouseUp(ev: MouseEvent) {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      handle.classList.remove("is-dragging");

      const dx = growDir * (ev.clientX - startX);
      const newNameWidth = currentNameWidth + dx;
      const ratio = Math.max(
        15,
        Math.min(85, (newNameWidth / textAreaWidth) * 100),
      );
      saveSplit(ratio);
      positionHandle();
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  });

  handle.addEventListener("dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
    explorer!.style.setProperty("--doc-explorer-split", "50%");
    saveSplit(50);
    requestAnimationFrame(positionHandle);
  });
}

document.addEventListener("astro:page-load", init);
