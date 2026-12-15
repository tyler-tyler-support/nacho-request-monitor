/** @jest-environment jsdom */
import {
  CAPTURE_ALLOWED_LABELS,
  maskText,
  scrubToken,
  sanitizeElement,
  emptyRedactionReport,
} from './captureSanitizer';

const html = (markup: string): Element => {
  const host = document.createElement('div');
  host.innerHTML = markup;
  return host.firstElementChild as Element;
};

describe('maskText', () => {
  it('keeps length and whitespace shape but replaces every visible char', () => {
    expect(maskText('Hello World 42')).toBe('xxxxx xxxxx xx');
  });

  it('keeps allow-listed labels verbatim', () => {
    expect(maskText('Save', ['Save'])).toBe('Save');
    expect(maskText('  Save  ', ['Save'])).toBe('  Save  ');
  });

  it('matches allow-list case-sensitively and whole-string only', () => {
    expect(maskText('save', ['Save'])).toBe('xxxx');
    expect(maskText('Save acme', ['Save'])).toBe('xxxx xxxx');
  });
});

describe('scrubToken', () => {
  it('replaces GUIDs, emails and long digit runs', () => {
    expect(scrubToken('row-3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe('row-{guid}');
    expect(scrubToken('a.b@example.com')).toBe('{email}');
    expect(scrubToken('case-1234567')).toBe('case-{n}');
  });

  it('leaves short digits alone', () => {
    expect(scrubToken('cell-0-12')).toBe('cell-0-12');
  });
});

describe('sanitizeElement', () => {
  it('records tag, id, classes and role; drops text by default', () => {
    const { skeleton } = sanitizeElement(
      html('<div id="main" class="a b" role="grid">Secret Customer</div>')
    );
    expect(skeleton.tag).toBe('div');
    expect(skeleton.id).toBe('main');
    expect(skeleton.classes).toEqual(['a', 'b']);
    expect(skeleton.role).toBe('grid');
    expect(skeleton.text).toBe('xxxxxx xxxxxxxx');
  });

  it('keeps allow-listed button text', () => {
    const { skeleton } = sanitizeElement(html('<button>Save</button>'));
    expect(skeleton.text).toBe('Save');
    expect(CAPTURE_ALLOWED_LABELS).toContain('Save');
  });

  it('keeps data-test-id values but masks other data-* values', () => {
    const { skeleton } = sanitizeElement(
      html('<div data-test-id="generic-table-cells-id" data-customer="Acme Corp"></div>')
    );
    expect(skeleton.attrs).toEqual({
      'data-test-id': 'generic-table-cells-id',
      'data-customer': 'xxxx xxxx',
    });
  });

  it('keeps col-id (a grid column name the Dynamics scraper keys on) but still masks other attributes', () => {
    const { skeleton } = sanitizeElement(html('<div class="ag-cell" col-id="statuscode" data-customer="Acme Corp"></div>'));
    expect(skeleton.attrs).toEqual({ 'col-id': 'statuscode', 'data-customer': 'xxxx xxxx' });
  });

  it('drops non-structural attributes such as href, value, src, title', () => {
    const { skeleton } = sanitizeElement(
      html('<a href="https://x.test/?token=abc" title="t" value="v" src="s">link</a>')
    );
    expect(skeleton.attrs).toBeUndefined();
  });

  it('masks aria-label as text', () => {
    const { skeleton } = sanitizeElement(html('<span aria-label="Jane Doe"></span>'));
    expect(skeleton.attrs).toEqual({ 'aria-label': 'xxxx xxx' });
  });

  it('scrubs GUIDs and digit runs out of ids and classes', () => {
    const { skeleton } = sanitizeElement(
      html('<div id="row-3f2504e0-4f89-41d3-9a0c-0305e82c3301" class="c-12345678"></div>')
    );
    expect(skeleton.id).toBe('row-{guid}');
    expect(skeleton.classes).toEqual(['c-{n}']);
  });

  it('nests children and ignores script/style content', () => {
    const { skeleton } = sanitizeElement(
      html('<ul><li>One</li><script>var secret=1</script><style>.x{}</style></ul>')
    );
    expect(skeleton.children).toHaveLength(1);
    expect(skeleton.children?.[0].tag).toBe('li');
  });

  it('truncates past maxDepth and flags it', () => {
    const { skeleton, report } = sanitizeElement(html('<a><b><i><u>deep</u></i></b></a>'), {
      maxDepth: 2,
    });
    expect(skeleton.children?.[0].children?.[0].truncated).toBe(true);
    expect(skeleton.children?.[0].children?.[0].children).toBeUndefined();
    expect(report.nodesTruncated).toBeGreaterThan(0);
  });

  it('stops at maxNodes so a capture stays small', () => {
    const items = Array.from({ length: 50 }, () => '<li></li>').join('');
    const { report, skeleton } = sanitizeElement(html(`<ul>${items}</ul>`), {
      maxNodes: 10,
    });
    expect(skeleton.children!.length).toBeLessThan(50);
    expect(report.nodesTruncated).toBeGreaterThan(0);
  });

  it('reports redaction counts', () => {
    const { report } = sanitizeElement(
      html('<div><p>mail me at a@b.com</p><p>case 123456789</p><button>Save</button></div>')
    );
    expect(report.textNodes).toBe(3);
    expect(report.textNodesKept).toBe(1);
    expect(report.emailsRemoved).toBe(1);
    expect(report.idsRemoved).toBe(1);
  });

  it('never leaks the original text anywhere in the serialized output', () => {
    const { skeleton } = sanitizeElement(
      html(
        '<div aria-label="Jane Doe"><p>jane@acme.com 0001234567 3f2504e0-4f89-41d3-9a0c-0305e82c3301</p></div>'
      )
    );
    const out = JSON.stringify(skeleton);
    expect(out).not.toMatch(/jane|acme|0001234567|3f2504e0/i);
  });
});

describe('emptyRedactionReport', () => {
  it('starts at zero', () => {
    expect(emptyRedactionReport()).toEqual({
      textNodes: 0,
      textNodesKept: 0,
      emailsRemoved: 0,
      idsRemoved: 0,
      nodesTruncated: 0,
    });
  });
});
