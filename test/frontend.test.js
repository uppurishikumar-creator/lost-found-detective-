'use strict';
/**
 * Static checks on the frontend: accessibility basics in the HTML and wiring
 * between the HTML and the ES modules. Needs no browser, so it runs in CI in milliseconds.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}
const modules = [path.join(PUBLIC, 'app.js'), ...jsFiles(path.join(PUBLIC, 'js'))];

test('page declares language, title, viewport, main landmark and skip link', () => {
  assert.match(html, /<html[^>]*\blang="en"/);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /<meta[^>]*name="viewport"/);
  assert.match(html, /<main\b/);
  assert.match(html, /class="skip"/);
});

test('every image has alt text', () => {
  const images = html.match(/<img\b[^>]*>/g) || [];
  for (const tag of images) assert.match(tag, /\balt=/, `missing alt: ${tag}`);
});

test('every form field has a label', () => {
  const fields = html.match(/<(input|select|textarea)\b[^>]*>/g) || [];
  assert.ok(fields.length > 0);
  for (const tag of fields) {
    if (/type="hidden"/.test(tag)) continue;
    const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
    const labelled = /aria-label=/.test(tag) || (id && new RegExp(`<label[^>]*for="${id}"`).test(html));
    // Fields wrapped by a <label> are labelled implicitly: look for an opening label before the tag.
    const wrapped = new RegExp(
      `<label[^>]*>(?:(?!</label>)[\\s\\S])*${tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
    ).test(html);
    assert.ok(labelled || wrapped, `unlabelled field: ${tag}`);
  }
});

test('pages never rely on inline scripts or styles (strict CSP)', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  assert.doesNotMatch(html, /\sstyle="/);
  assert.doesNotMatch(html, /\son[a-z]+="/);
});

test('all relative imports between frontend modules resolve', () => {
  for (const file of modules) {
    const source = fs.readFileSync(file, 'utf8');
    for (const [, spec] of source.matchAll(/from\s+'(\.[^']+)'/g)) {
      assert.ok(
        fs.existsSync(path.resolve(path.dirname(file), spec)),
        `${path.relative(PUBLIC, file)} imports missing ${spec}`
      );
    }
  }
});

test('every element id the scripts look up exists in index.html', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const file of modules) {
    const source = fs.readFileSync(file, 'utf8');
    for (const [, id] of source.matchAll(/\$\('#([\w-]+)'\)/g)) {
      assert.ok(ids.has(id), `${path.relative(PUBLIC, file)} looks up #${id}, which is not in index.html`);
    }
  }
});

test('every stylesheet linked from index.html exists', () => {
  for (const [, href] of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(PUBLIC, href.split('?')[0])), `missing stylesheet ${href}`);
  }
});
