/**
 * Nesting-depth limit on every HTML parse (html-sanitizer.ts loadHtml).
 *
 * cheerio's domutils 3 takes quadratic time, and overflows the stack, on deeply
 * nested HTML (GHSA-qx47-vpjg-465w, GHSA-42h4-gpjh-8xhf, GHSA-f3vc-4w2g-4762),
 * and the patched domutils 4 works with no cheerio release.
 * scripts/lib/npm-audit-exceptions.json accepts those advisories BECAUSE of this
 * limit, so a failure here also invalidates the exceptions.
 *
 * Registered via Tests/L0.ts, which mocha actually runs.
 */

import assert = require('assert');
import fs = require('fs');
import path = require('path');
import { loadHtml, MAX_HTML_DEPTH, sanitizeRenderedHtml } from '../src/html-sanitizer';
import { sanitizeHtmlForPublish, validateHtmlContent } from '../src/html-validate';

const TOO_DEEP = /nested more than 512 elements deep/;
const nested = (levels: number, inner = 'x'): string => '<div>'.repeat(levels) + inner + '</div>'.repeat(levels);
// <html> and <body> are the first two levels of every parsed document.
const DEEPEST = MAX_HTML_DEPTH - 2;

describe('HTML nesting-depth limit', () => {
    it('accepts a document at the limit and refuses one level more', () => {
        assert.strictEqual(sanitizeRenderedHtml(nested(DEEPEST)), nested(DEEPEST));
        assert.throws(() => sanitizeRenderedHtml(nested(DEEPEST + 1)), TOO_DEEP);
    });

    it('measures the parsed tree: sibling and implied-end-tag content is not nesting', () => {
        assert.doesNotThrow(() => loadHtml('<p>a'.repeat(20000)));
        assert.doesNotThrow(() => loadHtml('<br>'.repeat(20000)));
        assert.throws(() => loadHtml('<b><i>'.repeat(MAX_HTML_DEPTH)), TOO_DEEP);
    });

    it('refuses input that used to hang the task, without walking it through domutils', () => {
        const started = Date.now();
        assert.throws(() => sanitizeRenderedHtml(nested(100000)), TOO_DEEP);
        assert.ok(Date.now() - started < 8000, `took ${Date.now() - started}ms; it was over 25 seconds before the limit`);
    });

    it('covers validation, which `force` does not bypass, and the publish sanitizer', () => {
        assert.throws(() => validateHtmlContent(nested(MAX_HTML_DEPTH)), TOO_DEEP);
        assert.throws(() => validateHtmlContent(nested(MAX_HTML_DEPTH), true), TOO_DEEP);
        assert.throws(() => sanitizeHtmlForPublish(nested(MAX_HTML_DEPTH)), TOO_DEEP);
    });

    it('is the only place src/ parses HTML with cheerio', () => {
        const src = path.join(__dirname, '..', 'src');
        const users = fs.readdirSync(src)
            .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
            .filter((f) => /(?:from|require\()\s*['"]cheerio['"]/.test(fs.readFileSync(path.join(src, f), 'utf8')));
        assert.deepStrictEqual(users, ['html-sanitizer.ts'], 'a direct cheerio import skips the depth limit; use loadHtml()');
        const parses = fs.readFileSync(path.join(src, 'html-sanitizer.ts'), 'utf8').match(/cheerio\.load\(/g) ?? [];
        assert.strictEqual(parses.length, 1, 'html-sanitizer.ts must parse only inside loadHtml()');
    });
});
