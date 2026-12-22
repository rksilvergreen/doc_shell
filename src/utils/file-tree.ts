/**
 * file-tree — builds a hierarchical folder/file tree from a flat Astro
 * content collection and optional `_folder.json` metadata files.
 *
 * The tree is the central data structure consumed by the file explorer,
 * document dropdown, breadcrumbs, and prev/next navigation.
 */
import type { CollectionEntry } from "astro:content";

/* ═══════════════════════════════════════════════════════════════════════════
   Types
   ═══════════════════════════════════════════════════════════════════════════ */

export interface FolderMeta {
  title: string;
  description?: string;
  order?: number;
}

export interface FileNode {
  type: "file";
  name: string;
  slug: string;
  path: string;
  entry: CollectionEntry<"documents">;
}

export interface FolderNode {
  type: "folder";
  name: string;
  path: string;
  meta: FolderMeta;
  children: TreeNode[];
}

export type TreeNode = FolderNode | FileNode;

/**
 * A map from folder path (relative to collection root, e.g. `"guides"`,
 * `"guides/advanced"`) to its metadata.  The root folder is keyed by `""`.
 */
export type FolderMetaMap = Record<string, FolderMeta>;

/**
 * A flattened tree item with depth information, useful for rendering
 * flat lists with indentation (e.g. the document dropdown).
 */
export interface FlatTreeItem {
  type: "folder" | "file";
  depth: number;
  node: TreeNode;
}

/* ═══════════════════════════════════════════════════════════════════════════
   Parsing
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Capitalise a directory name for display when no `_folder.json` exists.
 *
 *   `"getting-started"` → `"Getting Started"`
 */
function inferTitle(name: string): string {
  return name
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Parse a Vite `import.meta.glob` result of `_folder.json` files into a
 * {@link FolderMetaMap}.
 *
 * @param globResult — the glob record, e.g.:
 *   ```ts
 *   import.meta.glob('../content/documents/**\/_folder.json', { eager: true })
 *   ```
 * @param collectionName — name of the content collection directory
 *   (default `"documents"`).  Used to strip the leading path.
 */
export function parseFolderMeta(
  globResult: Record<string, any>,
  collectionName: string = "documents",
): FolderMetaMap {
  const map: FolderMetaMap = {};
  const marker = `${collectionName}/`;

  for (const [filePath, mod] of Object.entries(globResult)) {
    const markerIdx = filePath.lastIndexOf(marker);
    if (markerIdx === -1) continue;

    let relative = filePath.substring(markerIdx + marker.length);
    relative = relative.replace(/\/?_folder\.json$/, "");

    map[relative] = mod.default || mod;
  }

  return map;
}

/* ═══════════════════════════════════════════════════════════════════════════
   Tree building
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Build a hierarchical {@link FolderNode} tree from a flat content
 * collection and an optional folder-metadata map.
 *
 * Documents are placed in the tree according to their slug path segments
 * (e.g. `"guides/setup"` → folder `"guides"` → file `"setup"`).  Missing
 * intermediate folders are created automatically with an inferred title.
 *
 * Children are sorted: **folders first** (by `order`), then **files** (by
 * `order`).
 */
export function buildFileTree(
  collection: CollectionEntry<"documents">[],
  folderMeta: FolderMetaMap = {},
): FolderNode {
  const rootMeta = folderMeta[""] ?? { title: "Documents", order: 0 };
  const root: FolderNode = {
    type: "folder",
    name: "",
    path: "",
    meta: rootMeta,
    children: [],
  };

  const folderMap = new Map<string, FolderNode>();
  folderMap.set("", root);

  function ensureFolder(folderPath: string): FolderNode {
    if (folderMap.has(folderPath)) return folderMap.get(folderPath)!;

    const segments = folderPath.split("/");
    const name = segments[segments.length - 1];
    const parentPath = segments.slice(0, -1).join("/");

    const meta = folderMeta[folderPath] ?? {
      title: inferTitle(name),
      order: 0,
    };

    const node: FolderNode = {
      type: "folder",
      name,
      path: folderPath,
      meta,
      children: [],
    };

    folderMap.set(folderPath, node);
    const parent = ensureFolder(parentPath);
    parent.children.push(node);

    return node;
  }

  const docs = collection.filter(
    (e) => !/(?:^|\/)_folder(\.json)?$/.test(e.slug ?? e.id),
  );

  for (const entry of docs) {
    const slug = entry.slug;
    const segments = slug.split("/");
    const fileName = segments[segments.length - 1];
    const folderPath = segments.slice(0, -1).join("/");

    const parent = ensureFolder(folderPath);

    parent.children.push({
      type: "file",
      name: fileName,
      slug,
      path: slug,
      entry,
    });
  }

  for (const folderPath of Object.keys(folderMeta)) {
    if (folderPath !== "") ensureFolder(folderPath);
  }

  function sortChildren(node: FolderNode) {
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      const orderA =
        a.type === "folder" ? (a.meta.order ?? 0) : (a.entry.data.order ?? 0);
      const orderB =
        b.type === "folder" ? (b.meta.order ?? 0) : (b.entry.data.order ?? 0);
      return orderA - orderB;
    });
    for (const child of node.children) {
      if (child.type === "folder") sortChildren(child);
    }
  }

  sortChildren(root);
  return root;
}

/* ═══════════════════════════════════════════════════════════════════════════
   Queries
   ═══════════════════════════════════════════════════════════════════════════ */

/** Find a folder node by its path (e.g. `""` for root, `"guides/advanced"`). */
export function findFolder(
  root: FolderNode,
  path: string,
): FolderNode | undefined {
  if (root.path === path) return root;
  for (const child of root.children) {
    if (child.type === "folder") {
      const found = findFolder(child, path);
      if (found) return found;
    }
  }
  return undefined;
}

/** Find a file node by slug. */
export function findFile(
  root: FolderNode,
  slug: string,
): FileNode | undefined {
  for (const child of root.children) {
    if (child.type === "file" && child.slug === slug) return child;
    if (child.type === "folder") {
      const found = findFile(child, slug);
      if (found) return found;
    }
  }
  return undefined;
}

/** Collect every folder in the tree (depth-first, including root). */
export function getAllFolders(root: FolderNode): FolderNode[] {
  const result: FolderNode[] = [root];
  for (const child of root.children) {
    if (child.type === "folder") result.push(...getAllFolders(child));
  }
  return result;
}

/** Collect every file in the tree (depth-first). */
export function getAllFiles(root: FolderNode): FileNode[] {
  const result: FileNode[] = [];
  for (const child of root.children) {
    if (child.type === "file") result.push(child);
    else result.push(...getAllFiles(child));
  }
  return result;
}

/**
 * Flatten the tree into a linear list with depth information.
 * Useful for rendering flat UI with indentation (e.g. the dropdown).
 */
export function flattenTree(
  root: FolderNode,
  startDepth: number = 0,
): FlatTreeItem[] {
  const result: FlatTreeItem[] = [];
  for (const child of root.children) {
    result.push({ type: child.type, depth: startDepth, node: child });
    if (child.type === "folder") {
      result.push(...flattenTree(child, startDepth + 1));
    }
  }
  return result;
}

/**
 * Build a breadcrumb trail from root to the given path.
 *
 * Returns an array of `{ title, href }` objects.  The last item
 * represents the current location and can be rendered without a link.
 */
export function getBreadcrumbs(
  root: FolderNode,
  path: string,
): { title: string; href: string }[] {
  const crumbs: { title: string; href: string }[] = [
    { title: root.meta.title, href: "/" },
  ];

  if (!path) return crumbs;

  const segments = path.split("/");
  let currentPath = "";

  for (const segment of segments) {
    currentPath = currentPath ? `${currentPath}/${segment}` : segment;
    const folder = findFolder(root, currentPath);
    if (folder) {
      crumbs.push({ title: folder.meta.title, href: `/${currentPath}/` });
    } else {
      const file = findFile(root, currentPath);
      if (file) {
        crumbs.push({
          title: file.entry.data.title,
          href: `/${currentPath}/`,
        });
      }
    }
  }

  return crumbs;
}

/** Flatten all files in depth-first order (alias for prev/next navigation). */
export function flattenFiles(root: FolderNode): FileNode[] {
  return getAllFiles(root);
}
