/**
 * Checks that a diagnostics capture (or a folder of fixtures) is safe to share or commit.
 *   npm run capture:check <file-or-folder>...
 * Exit 0 = clean (warnings allowed), 1 = findings, 2 = usage or read error.
 * Findings name the rule and JSON path only: the offending value is never printed.
 */
const fs = require('fs');
const path = require('path');

const ALLOWED_LABELS = require('../src/shared/utils/captureAllowedLabels.json');
const KEPT_ATTRS = ['data-test-id', 'data-testid', 'col-id'];
const MAX_REPORTED = 50;
const SCANNED = /\.(json|html?|txt|md)$/i;

const PATTERNS = [
  ['email', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
  ['guid', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['digits', /\d{5,}/],
  ['url-query', /https?:\/\/[^\s"']*\?[^\s"']+/i],
  ['token', /\bgh[pousr]_[A-Za-z0-9]{20,}/],
  ['token', /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+/],
  ['token', /\bBearer\s+\S+/i],
  ['token', /\bAKIA[0-9A-Z]{16}\b/],
  ['token', /(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[A-Za-z])[A-Za-z0-9+/_-]{32,}/],
];

function scanString(value, where, out) {
  for (const [rule, re] of PATTERNS) {
    if (re.test(value)) out.push({ rule, path: where, severity: 'error' });
  }
}

const isMasked = (v) => /^[x\s]*$/.test(v) || ALLOWED_LABELS.includes(v.trim());
const nameLike = (v) => /[a-z0-9_-][A-Z][a-z]|^[A-Z][a-z]/.test(v);

function walk(node, where, key, parentKey, out) {
  if (typeof node === 'string') {
    scanString(node, where, out);
    const keptAttr = parentKey === 'attrs' && KEPT_ATTRS.includes(key);
    if ((key === 'text' || parentKey === 'attrs') && !keptAttr && !isMasked(node)) {
      out.push({ rule: 'free-text', path: where, severity: 'error' });
    }
    if ((key === 'id' || parentKey === 'classes') && nameLike(node)) {
      out.push({ rule: 'name-like-token', path: where, severity: 'warn' });
    }
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => walk(v, `${where}[${i}]`, key, key, out));
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walk(v, where ? `${where}.${k}` : k, k, key, out);
  }
}

/** @returns {{ok: boolean, findings: {rule: string, path: string, severity: string}[]}} */
function checkText(text, name = 'input.json') {
  const out = [];
  let parsed;
  if (/\.json$/i.test(name)) {
    try {
      parsed = JSON.parse(text);
    } catch {
      out.push({ rule: 'invalid-json', path: '$', severity: 'error' });
    }
  }
  if (parsed !== undefined) walk(parsed, '', '', '', out);
  else if (!out.length) text.split('\n').forEach((line, i) => scanString(line, `line ${i + 1}`, out));
  const seen = new Set();
  const findings = out.filter((f) => {
    const k = `${f.rule}|${f.path}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  return { ok: !findings.some((f) => f.severity === 'error'), findings };
}

function collect(p) {
  const stat = fs.statSync(p);
  if (!stat.isDirectory()) return [p];
  return fs.readdirSync(p).flatMap((n) => {
    const full = path.join(p, n);
    return fs.statSync(full).isDirectory() || SCANNED.test(n) ? collect(full) : [];
  });
}

function checkPaths(paths) {
  const files = paths.flatMap(collect);
  const findings = files.flatMap((file) =>
    checkText(fs.readFileSync(file, 'utf8'), file).findings.map((f) => ({ ...f, file }))
  );
  return { ok: !findings.some((f) => f.severity === 'error'), files: files.length, findings };
}

module.exports = { checkText, checkPaths };

if (require.main === module) {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('Usage: npm run capture:check <file-or-folder>...');
    process.exit(2);
  }
  let res;
  try {
    res = checkPaths(args);
  } catch (e) {
    console.error(`capture:check: ${e.message}`);
    process.exit(2);
  }
  const errors = res.findings.filter((f) => f.severity === 'error').length;
  console.log(
    `capture:check: ${res.files} file(s), ${errors} error(s), ${res.findings.length - errors} warning(s)`
  );
  res.findings
    .slice(0, MAX_REPORTED)
    .forEach((f) => console.log(`  ${f.severity} ${f.file}: ${f.path} [${f.rule}]`));
  if (res.findings.length > MAX_REPORTED) console.log(`  ...and ${res.findings.length - MAX_REPORTED} more`);
  process.exit(res.ok ? 0 : 1);
}
