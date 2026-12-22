/**
 * direction — client-side helper for scripts that work in physical
 * coordinates (pointer positions, bounding rects) and so have to know
 * which way the page is laid out.
 *
 * The direction is set once per project (`docShell({ dir })`) and written
 * to `<html dir>` by MainLayout.
 */

/** True when the page is laid out right to left. */
export function isRtl(): boolean {
  return document.documentElement.dir === "rtl";
}
