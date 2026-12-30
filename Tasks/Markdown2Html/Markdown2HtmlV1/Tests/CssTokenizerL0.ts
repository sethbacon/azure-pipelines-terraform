// SHARED MODULE: byte-identical in Markdown2Html and PublishKbArticle (scripts/check-shared-modules.js).
import * as assert from 'assert';
import { cssHasDangerousConstruct } from '../src/uri-scheme-guard';

/**
 * Where a browser sees a comment, a string and an escape (azure-pipelines-terraform#1106).
 * Chromium 149 applies the rule in every stylesheet that is blocked here, except image()
 * and src(), which it does not know yet, and the comment without an end. It applies none
 * in those that are allowed.
 */
const BS = '\\';
const FETCH = '.a{background:url(https://evil.example.com/x)}';
const OVERLAY = '.a{position:fixed}';

const BLOCKED: Array<[string, string]> = [
    ['a rule between comment delimiters in double-quoted strings', `.b{content:"/*"} ${FETCH} .c{content:"*/"}`],
    ['a rule between comment delimiters in single-quoted strings', `.b{content:'/*'} ${OVERLAY} .c{content:'*/'}`],
    ['a string that has the other kind of quote', `.b{content:"'/*"} ${FETCH} .c{content:"*/'"}`],
    ['a string that has an escaped quote', `.b{content:"${BS}"/*"} ${FETCH} .c{content:"*/"}`],
    ['a string that continues after an escaped line break', `.b{content:"${BS}\n/*"} ${FETCH} .c{content:"*/"}`],
    ['a string that continues after an escaped CR LF', `.b{content:"${BS}\r\n/*"} ${FETCH} .c{content:"*/"}`],
    ['a quote inside a comment, which starts no string', `/* " */ ${FETCH} /* " */`],
    ['an escaped slash, which starts no comment', `.b${BS}/* {} ${FETCH} /* */`],
    ['an escaped quote, which starts no string', `.b${BS}"/*"*/ {} ${FETCH} .c{content:"/*"}`],
    ['a string that a line break ends', `.b{content:"\n;color:red} .b{content:"/*"} ${FETCH} .c{content:"*/"}`],
    ['a CR LF after a hexadecimal escape', `.a{background:${BS}75\r\nrl(https://evil.example.com/x)}`],
    ['image-set() with a string', '.a{background:image-set("https://evil.example.com/x" 1x)}'],
    ['-webkit-image-set() with a string', '.a{background:-webkit-image-set("https://evil.example.com/x" 1x)}'],
    ['image() with a string', '.a{background:image("https://evil.example.com/x")}'],
    ['image() after a value and a comment', '.a{background:red/**/image("https://evil.example.com/x")}'],
    ['src() with a string', '.a{background:src("https://evil.example.com/x")}'],
    ['a position that a custom property holds', ':root{--p:fixed} .a{position:var(--p)}'],
    ['a position after a comment', '.a{position/**/:/**/fixed}'],
    ['a comment without an end', `/* ${FETCH}`],
];

const ALLOWED: Array<[string, string]> = [
    ['a rule in a comment', `/* ${FETCH} */ .b{color:red}`],
    ['a comment that has quotes', '/* it\'s "fine" */ .b{color:red} /* isn\'t it */'],
    ['strings that have comment delimiters', '.b::before{content:"/* note */"} .c::after{content:\'*/\'}'],
    ['a position that stays in the flow', '.a{position:relative} .b{position: static}'],
    ['other properties that end in position', '.a{background-position:0 0;object-position:50% 50%;list-style-position:inside}'],
    ['words that end in image or src', '.my-image(x){} .a{--src:1;content:"an image (left)"}'],
];

describe('CSS check: comments, strings and escapes as a browser reads them (#1106)', () => {
    for (const [what, css] of BLOCKED) it(`blocks ${what}`, () => assert.strictEqual(cssHasDangerousConstruct(css), true, css));
    for (const [what, css] of ALLOWED) it(`allows ${what}`, () => assert.strictEqual(cssHasDangerousConstruct(css), false, css));

    it('checks a long run of comment starts without an end in reasonable time', () => {
        const started = Date.now();
        assert.strictEqual(cssHasDangerousConstruct('/* '.repeat(200_000)), false);
        assert.ok(Date.now() - started < 2_000);
    });
});
