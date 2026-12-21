/**
 * remark-row-ref — MDX remark plugin that resolves `<TR from="…" />` at
 * build time.  The referencing row is filled with a copy of the cells of
 * the row it points at, which may sit in any table of any document.
 *
 * `from` takes the same address as `<Link to>`:
 *   - A bare id or hash ("row-atlas", "#row-atlas") → a row in this document
 *   - A path and hash   ("/main/#row-atlas")        → a row in another document
 *
 * The copy is made on the MDX tree, so copied cells render exactly like
 * hand-written ones.  Rules:
 *   - The referencing row must be empty.  It keeps its own `id` and
 *     `class`; the source row's `id` is not copied, and rows nested inside
 *     the copied cells lose their ids.
 *   - Same-page links inside a row copied from another document are
 *     rewritten to point at that document.
 *   - A reference to a referencing row follows through to the original.
 *   - A missing document or row, or a circular reference, fails the build.
 *   - A copied row whose cell count differs from its table's header logs
 *     a warning.
 *
 * Limits: the source row is found by a literal `id` in the document's own
 * MDX file (not in files that document imports), and copied cells must not
 * depend on imports or variables of the source file.
 *
 * Another document is read by parsing its file with the same processor
 * and running the remark plugins listed before this one, so its cells
 * reach this plugin in the same state as the current document's.
 *
 * In `astro dev` the doc-shell integration uses {@link rowRefDependents}
 * to re-render a document when a document it copies from changes.
 *
 * Usage (astro.config):
 *   import { remarkRowRef } from 'doc-shell/plugins/remark-row-ref';
 *   integrations: [mdx({ remarkPlugins: [remarkSectionLevel, remarkRowRef] })]
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

export interface RemarkRowRefOptions {
  /**
   * Directory whose MDX files are the site's documents, so that
   * `<dir>/guides/setup.mdx` is the document at `/guides/setup/`.
   * Defaults to the `src/content/<collection>` directory that contains
   * the file being compiled.
   */
  contentDir?: string;
}

interface MdxJsxAttribute {
  type: string;
  name?: string;
  value?: unknown;
}

interface MdastNode {
  type: string;
  name?: string | null;
  value?: unknown;
  url?: string;
  attributes?: MdxJsxAttribute[];
  children?: MdastNode[];
  position?: unknown;
}

interface VFileLike {
  path: string;
  data: Record<string, unknown>;
  fail(reason: string, place?: unknown): never;
}

interface ProcessorLike {
  parse(file: VFileLike): MdastNode;
  run(tree: MdastNode, file: VFileLike): Promise<MdastNode>;
}

/** A document's file path and its tree as this plugin receives it. */
interface Doc {
  file: string;
  tree: MdastNode;
}

/** Marks a file that is compiled only to read its rows. */
const CAPTURE = "docShellRowRefCapture";

/** Thrown by this plugin to end a capture run and hand back the tree. */
class TreeCaptured extends Error {
  tree: MdastNode;
  constructor(tree: MdastNode) {
    super("remark-row-ref: tree captured");
    this.tree = tree;
  }
}

/** A reference that cannot be resolved; reported against the row. */
class RowRefError extends Error {}

/* ── Paths ──────────────────────────────────────────────────────────────── */

const slash = (path: string) => path.replace(/\\/g, "/");

/** Comparable form of a path (Windows paths differ in case and slashes). */
const pathKey = (path: string) =>
  process.platform === "win32" ? slash(path).toLowerCase() : slash(path);

/** A path as shown in messages: relative to the project, one form per file. */
const displayPath = (path: string) => slash(relative(process.cwd(), pathKey(path)));

/** Slug of one path segment, as Astro derives it for content entries. */
function slugify(segment: string): string {
  return segment
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");
}

/** Map every document under `contentDir` from its slug to its file. */
function listDocuments(contentDir: string): Map<string, string> {
  const documents = new Map<string, string>();
  const scan = (dir: string, folders: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith("_") || entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        scan(full, [...folders, slugify(entry.name)]);
      } else if (extname(entry.name) === ".mdx") {
        const stem = slugify(entry.name.slice(0, -".mdx".length));
        const isFolderIndex = stem === "index" && folders.length > 0;
        const slug = (isFolderIndex ? folders : [...folders, stem]).join("/");
        documents.set(slug, slash(full));
      }
    }
  };
  scan(contentDir, []);
  return documents;
}

/** Blank out a leading YAML frontmatter block, keeping line numbers. */
function blankFrontmatter(source: string): string {
  return source.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[^\S\n]*(?=\n|$)/, (block) =>
    block.replace(/[^\n]/g, " "),
  );
}

/* ── Tree helpers ───────────────────────────────────────────────────────── */

function isElement(node: MdastNode, name: string): boolean {
  return (
    (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
    node.name === name
  );
}

function findAttr(node: MdastNode, name: string): MdxJsxAttribute | undefined {
  return node.attributes?.find(
    (a) => a.type === "mdxJsxAttribute" && a.name === name,
  );
}

/** Value of a string-literal attribute; undefined for expressions. */
function getAttr(node: MdastNode, name: string): string | undefined {
  const value = findAttr(node, name)?.value;
  return typeof value === "string" ? value : undefined;
}

function removeAttr(node: MdastNode, name: string): void {
  const attr = findAttr(node, name);
  if (attr) node.attributes = node.attributes!.filter((a) => a !== attr);
}

/** Visit `node` and its descendants, with the nearest enclosing <Table>. */
function walk(
  node: MdastNode,
  visit: (node: MdastNode, table: MdastNode | undefined) => void,
  table?: MdastNode,
): void {
  visit(node, table);
  const inner = isElement(node, "Table") ? node : table;
  for (const child of node.children ?? []) walk(child, visit, inner);
}

/** Elements called `name` under `node`, skipping tables nested in cells. */
function ownElements(node: MdastNode, name: string): MdastNode[] {
  const found: MdastNode[] = [];
  for (const child of node.children ?? []) {
    if (isElement(child, name)) found.push(child);
    else if (!isElement(child, "Table")) found.push(...ownElements(child, name));
  }
  return found;
}

/** Number of columns in a table's header row, or 0 if it has none. */
function headerColumns(table: MdastNode): number {
  const head = ownElements(table, "THead")[0];
  const row = head && ownElements(head, "TR")[0];
  return row ? ownElements(row, "TH").length : 0;
}

function countCells(cells: MdastNode[]): number {
  const row = { type: "root", children: cells };
  return ownElements(row, "TD").length + ownElements(row, "TH").length;
}

const rowIndexes = new WeakMap<MdastNode, Map<string, MdastNode>>();

/** Find the row with a literal `id` in a document tree. */
function findRow(tree: MdastNode, id: string): MdastNode | undefined {
  let index = rowIndexes.get(tree);
  if (!index) {
    const rows = new Map<string, MdastNode>();
    walk(tree, (node) => {
      const rowId = isElement(node, "TR") ? getAttr(node, "id") : undefined;
      if (rowId && !rows.has(rowId)) rows.set(rowId, node);
    });
    rowIndexes.set(tree, (index = rows));
  }
  return index.get(id);
}

/** Copy a row's cells so they can be placed in another row. */
function copyCells(row: MdastNode): MdastNode[] {
  const cells = structuredClone(row.children ?? []);
  for (const cell of cells) {
    walk(cell, (node) => {
      // Positions refer to the source file, and the row's nested ids
      // belong to the original.
      delete node.position;
      if (isElement(node, "TR")) removeAttr(node, "id");
    });
  }
  return cells;
}

/** Point same-page links in `cells` at the document they came from. */
function rebaseLinks(cells: MdastNode[], url: string): void {
  for (const cell of cells) {
    walk(cell, (node) => {
      if (node.type === "link") {
        if (node.url?.startsWith("#")) node.url = url + node.url;
      } else if (isElement(node, "Link")) {
        const to = findAttr(node, "to");
        if (typeof to?.value !== "string" || to.value.includes("/")) return;
        to.value = url + (to.value.startsWith("#") ? "" : "#") + to.value;
      } else if (isElement(node, "a")) {
        const href = findAttr(node, "href");
        if (typeof href?.value === "string" && href.value.startsWith("#")) {
          href.value = url + href.value;
        }
      }
    });
  }
}

/** Split a `from` address into an optional document path and a row id. */
function parseFrom(from: string): { path: string | null; id: string } {
  const hashIdx = from.indexOf("#");
  const path = hashIdx === -1 ? "" : from.slice(0, hashIdx);
  const id = hashIdx === -1 ? from : from.slice(hashIdx + 1);
  if (!id || id.includes("/")) {
    throw new RowRefError(
      'expected a row id ("row-a") or a document path with a row id ("/doc/#row-a")',
    );
  }
  return { path: path || null, id };
}

/* ── Dependencies between documents (for the dev server) ────────────────── */

/** Compiled file → the files it copied rows from (as path keys). */
const dependencies = new Map<string, Set<string>>();

/** Files whose compiled output copies rows from `file`. */
export function rowRefDependents(file: string): string[] {
  const key = pathKey(file);
  const dependents: string[] = [];
  for (const [dependent, sources] of dependencies) {
    if (sources.has(key)) dependents.push(dependent);
  }
  return dependents;
}

/* ── Plugin ─────────────────────────────────────────────────────────────── */

export function remarkRowRef(this: unknown, options: RemarkRowRefOptions = {}) {
  const processor = this as ProcessorLike;
  const documentsByDir = new Map<string, Map<string, string>>();
  const loaded = new Map<string, { mtimeMs: number; tree: Promise<MdastNode> }>();

  function contentDirOf(file: string): string {
    if (options.contentDir) return slash(resolve(options.contentDir));
    const match = /^(.*\/src\/content\/[^/]+)\//.exec(slash(file));
    if (match) return match[1];
    throw new RowRefError(
      `cannot tell which folder holds the documents for ${file}; set the contentDir option of remarkRowRef`,
    );
  }

  /** Resolve a document path written in `fromFile` to a file and its URL. */
  function locate(path: string, fromFile: string): { file: string; url: string } {
    const contentDir = contentDirOf(fromFile);
    const list = () => {
      try {
        const documents = listDocuments(contentDir);
        documentsByDir.set(contentDir, documents);
        return documents;
      } catch {
        throw new RowRefError(`cannot read the documents folder ${contentDir}`);
      }
    };
    let documents = documentsByDir.get(contentDir) ?? list();

    // Relative paths resolve against the URL of the document they are in.
    const fromKey = pathKey(fromFile);
    const ownSlug = [...documents].find(([, f]) => pathKey(f) === fromKey)?.[0];
    const url = new URL(path, `http://doc/${ownSlug ? `${ownSlug}/` : ""}`).pathname;
    const slug = decodeURIComponent(url).replace(/^\/+|\/+$/g, "");

    // A miss may be a document created since the folder was listed.
    const file = documents.get(slug) ?? (documents = list()).get(slug);
    if (!file) throw new RowRefError(`there is no document at "${url}"`);
    return { file, url };
  }

  /** Parse another document up to the point where this plugin runs. */
  function load(file: string, like: VFileLike): Promise<MdastNode> {
    let mtimeMs: number;
    try {
      mtimeMs = statSync(file).mtimeMs;
    } catch {
      return Promise.reject(new RowRefError(`cannot read ${file}`));
    }
    const cached = loaded.get(file);
    if (cached?.mtimeMs === mtimeMs) return cached.tree;

    const capture = async (): Promise<MdastNode> => {
      const VFile = like.constructor as new (init: object) => VFileLike;
      const vfile = new VFile({
        path: file,
        value: blankFrontmatter(readFileSync(file, "utf8")),
        data: { [CAPTURE]: true, astro: { frontmatter: {} } },
      });
      try {
        await processor.run(processor.parse(vfile), vfile);
      } catch (error) {
        if (error instanceof TreeCaptured) return error.tree;
        const reason = error instanceof Error ? error.message : String(error);
        throw new RowRefError(`cannot compile ${file}: ${reason}`);
      }
      throw new RowRefError(`cannot compile ${file}`);
    };
    const tree = capture();
    loaded.set(file, { mtimeMs, tree });
    tree.catch(() => loaded.delete(file));
    return tree;
  }

  /**
   * Build the cells for `row`, a row with `from` in `doc`.
   * `trail` lists the rows already being resolved, to detect cycles;
   * every other document that is read is added to `sources`.
   */
  async function resolveCells(
    row: MdastNode,
    doc: Doc,
    trail: string[],
    sources: Set<string>,
    like: VFileLike,
  ): Promise<MdastNode[]> {
    const from = getAttr(row, "from");
    if (from === undefined) throw new RowRefError("`from` must be a plain string");
    if (row.children?.some((c) => c.type !== "text" || String(c.value).trim())) {
      throw new RowRefError("a row with `from` cannot have cells of its own");
    }

    const { path, id } = parseFrom(from);
    let source = doc;
    let url: string | null = null;
    if (path) {
      const target = locate(path, doc.file);
      if (pathKey(target.file) !== pathKey(doc.file)) {
        sources.add(pathKey(target.file));
        source = { file: target.file, tree: await load(target.file, like) };
        url = target.url;
      }
    }

    const key = `${displayPath(source.file)}#${id}`;
    if (trail.includes(key)) {
      throw new RowRefError(`circular reference: ${[...trail, key].join(" → ")}`);
    }

    const target = findRow(source.tree, id);
    if (!target) {
      throw new RowRefError(
        `there is no <TR id="${id}"> in ${displayPath(source.file)}`,
      );
    }

    const cells = findAttr(target, "from")
      ? await resolveCells(target, source, [...trail, key], sources, like)
      : copyCells(target);
    if (url) rebaseLinks(cells, url);
    return cells;
  }

  return async (tree: MdastNode, file: VFileLike) => {
    if (file.data[CAPTURE]) throw new TreeCaptured(tree);

    const self = slash(file.path);
    const refs: { row: MdastNode; table: MdastNode | undefined }[] = [];
    walk(tree, (node, table) => {
      if (isElement(node, "TR") && findAttr(node, "from")) refs.push({ row: node, table });
    });
    if (!refs.length) {
      dependencies.delete(self);
      return;
    }

    const sources = new Set<string>();
    dependencies.set(self, sources);
    const doc: Doc = { file: self, tree };

    // Resolve every row against the untouched tree, then fill them in.
    const copies: MdastNode[][] = [];
    for (const { row, table } of refs) {
      const from = getAttr(row, "from") ?? "…";
      const id = getAttr(row, "id");
      const trail = id ? [`${displayPath(self)}#${id}`] : [];
      let cells: MdastNode[];
      try {
        cells = await resolveCells(row, doc, trail, sources, file);
      } catch (error) {
        if (!(error instanceof RowRefError)) throw error;
        file.fail(`<TR from="${from}">: ${error.message}`, row.position);
      }
      copies.push(cells);

      const columns = table ? headerColumns(table) : 0;
      const count = countCells(cells);
      if (columns && count !== columns) {
        console.warn(
          `[doc-shell] ${displayPath(self)}: the row copied from "${from}" has ${count} cells, but its table header has ${columns} columns.`,
        );
      }
    }

    refs.forEach(({ row }, i) => {
      row.children = copies[i];
      removeAttr(row, "from");
    });
  };
}
