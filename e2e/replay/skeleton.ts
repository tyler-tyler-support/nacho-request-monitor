import fs from 'fs';
import path from 'path';

/** A node of a diagnostics-capture skeleton (see src/shared/utils/captureSanitizer.ts). */
export interface SkelNode {
  tag: string;
  attrs?: Record<string, string>;
  text?: string;
  children?: SkelNode[];
}

const VOID = new Set(['input', 'br', 'img', 'hr']);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function renderSkeleton(n: SkelNode): string {
  const attrs = Object.entries(n.attrs ?? {})
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
  if (VOID.has(n.tag)) return `<${n.tag}${attrs}>`;
  const kids = (n.children ?? []).map(renderSkeleton).join('');
  return `<${n.tag}${attrs}>${n.text ? esc(n.text) : ''}${kids}</${n.tag}>`;
}

export const loadSkeleton = (file: string): SkelNode =>
  JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8')).body;

export const findAll = (n: SkelNode, pred: (n: SkelNode) => boolean, out: SkelNode[] = []): SkelNode[] => {
  if (pred(n)) out.push(n);
  (n.children ?? []).forEach((c) => findAll(c, pred, out));
  return out;
};

export const testId = (n: SkelNode) => n.attrs?.['data-test-id'];
