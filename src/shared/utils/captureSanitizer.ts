/**
 * Default-deny sanitizer for scraper diagnostics captures.
 *
 * A capture records the structure of a page (tags, ids, classes, roles,
 * selected attributes) but never its content: every text node is replaced
 * with a length-preserving mask unless it exactly matches a known UI label.
 * Attribute values other than a small allow-list are masked too, and
 * everything not named here (href, src, value, title, ...) is dropped.
 */

export const CAPTURE_FORMAT_VERSION = 1;

/** Generic UI labels that carry no customer data. Whole-string, case-sensitive match. */
export const CAPTURE_ALLOWED_LABELS: readonly string[] = [
  "Save",
  "Cancel",
  "Close",
  "Search",
  "Filter",
  "Refresh",
  "Delete",
  "New",
  "Edit",
  "Open",
  "Submit",
  "OK",
  "Status",
  "Subject",
  "Requester",
  "Assignee",
  "Organization",
  "Updated",
  "Created",
  "Priority",
  "Owner",
  "Title",
  "Customer",
  "Case Number",
  "Created On",
  "Modified On",
];

/** Attributes whose values are structural selectors, not content. */
export const CAPTURE_KEPT_ATTRS: readonly string[] = [
  "data-test-id",
  "data-testid",
];

const SKIPPED_TAGS = new Set(["script", "style", "noscript", "template"]);

const GUID_RE =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const LONG_DIGITS_RE = /\d{5,}/g;

export interface RedactionReport {
  textNodes: number;
  textNodesKept: number;
  emailsRemoved: number;
  idsRemoved: number;
  nodesTruncated: number;
}

export const emptyRedactionReport = (): RedactionReport => ({
  textNodes: 0,
  textNodesKept: 0,
  emailsRemoved: 0,
  idsRemoved: 0,
  nodesTruncated: 0,
});

export interface SkeletonNode {
  tag: string;
  id?: string;
  classes?: string[];
  role?: string;
  attrs?: Record<string, string>;
  text?: string;
  truncated?: boolean;
  children?: SkeletonNode[];
}

export interface SanitizeOptions {
  allowLabels?: readonly string[];
  keepAttrs?: readonly string[];
  maxDepth?: number;
  maxNodes?: number;
}

export const DEFAULT_MAX_DEPTH = 12;
export const DEFAULT_MAX_NODES = 1500;

/** Replace every non-whitespace char with `x`, unless the trimmed text is an allowed label. */
export function maskText(
  text: string,
  allowLabels: readonly string[] = [],
): string {
  if (allowLabels.includes(text.trim())) return text;
  return text.replace(/\S/g, "x");
}

/** Strip GUIDs, emails and long digit runs from an identifier-like token. */
export function scrubToken(token: string, report?: RedactionReport): string {
  return token
    .replace(EMAIL_RE, () => {
      if (report) report.emailsRemoved++;
      return "{email}";
    })
    .replace(GUID_RE, () => {
      if (report) report.idsRemoved++;
      return "{guid}";
    })
    .replace(LONG_DIGITS_RE, () => {
      if (report) report.idsRemoved++;
      return "{n}";
    });
}

/** Mask free text, counting emails and ID-like runs that were present in it. */
function maskCounted(
  text: string,
  allow: readonly string[],
  report: RedactionReport,
): string {
  if (!allow.includes(text.trim())) {
    report.emailsRemoved += text.match(EMAIL_RE)?.length ?? 0;
    const rest = text.replace(EMAIL_RE, "");
    report.idsRemoved +=
      (rest.match(GUID_RE)?.length ?? 0) +
      (rest.replace(GUID_RE, "").match(LONG_DIGITS_RE)?.length ?? 0);
  }
  return maskText(text, allow);
}

interface Ctx {
  allow: readonly string[];
  keep: readonly string[];
  maxDepth: number;
  maxNodes: number;
  nodes: number;
  report: RedactionReport;
}

function directText(el: Element, ctx: Ctx): string | undefined {
  const parts: string[] = [];
  el.childNodes.forEach((n) => {
    if (n.nodeType !== 3) return;
    const t = (n.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!t) return;
    ctx.report.textNodes++;
    if (ctx.allow.includes(t)) ctx.report.textNodesKept++;
    parts.push(t);
  });
  if (!parts.length) return undefined;
  return maskCounted(parts.join(" "), ctx.allow, ctx.report);
}

function attrsOf(el: Element, ctx: Ctx): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const { name, value } of Array.from(el.attributes)) {
    if (ctx.keep.includes(name)) out[name] = scrubToken(value, ctx.report);
    else if (name === "aria-label" || name.startsWith("data-"))
      out[name] = maskText(value);
  }
  return Object.keys(out).length ? out : undefined;
}

function walk(el: Element, depth: number, ctx: Ctx): SkeletonNode {
  ctx.nodes++;
  const node: SkeletonNode = { tag: el.tagName.toLowerCase() };
  if (el.id) node.id = scrubToken(el.id, ctx.report);
  const classes = Array.from(el.classList).map((c) =>
    scrubToken(c, ctx.report),
  );
  if (classes.length) node.classes = classes;
  const role = el.getAttribute("role");
  if (role) node.role = scrubToken(role, ctx.report);
  const attrs = attrsOf(el, ctx);
  if (attrs) node.attrs = attrs;
  const text = directText(el, ctx);
  if (text !== undefined) node.text = text;

  const kids = Array.from(el.children).filter(
    (c) => !SKIPPED_TAGS.has(c.tagName.toLowerCase()),
  );
  if (!kids.length) return node;
  if (depth >= ctx.maxDepth) {
    node.truncated = true;
    ctx.report.nodesTruncated += kids.length;
    return node;
  }
  const children: SkeletonNode[] = [];
  for (let i = 0; i < kids.length; i++) {
    if (ctx.nodes >= ctx.maxNodes) {
      node.truncated = true;
      ctx.report.nodesTruncated += kids.length - i;
      break;
    }
    children.push(walk(kids[i], depth + 1, ctx));
  }
  if (children.length) node.children = children;
  return node;
}

export function sanitizeElement(
  root: Element,
  options: SanitizeOptions = {},
): { skeleton: SkeletonNode; report: RedactionReport } {
  const ctx: Ctx = {
    allow: options.allowLabels ?? CAPTURE_ALLOWED_LABELS,
    keep: options.keepAttrs ?? CAPTURE_KEPT_ATTRS,
    maxDepth: options.maxDepth ?? DEFAULT_MAX_DEPTH,
    maxNodes: options.maxNodes ?? DEFAULT_MAX_NODES,
    nodes: 0,
    report: emptyRedactionReport(),
  };
  const skeleton = walk(root, 0, ctx);
  return { skeleton, report: ctx.report };
}
