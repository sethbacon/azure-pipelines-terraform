import * as assert from 'assert';
import tasks = require('azure-pipelines-task-lib/task');
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { EnvironmentVariableHelper } from '@4cloudguru/pipeline-task-ado';
import { extractVarFileScalarStrings, maskSecureVarFileValues } from '../src/secure-var-file-masking';

/**
 * Grammar rows for #570 of azure-pipelines-packer. Every expected value is what
 * the real CLI resolves for that file (checked with `packer inspect -var-file`
 * and `terraform console -var-file`). Where the scanner and the CLI disagree, a
 * secret is left unmasked and nothing reports it.
 */
describe('secure var-file scanner reads HCL the way the CLI does', () => {
    const ROWS: Array<[name: string, content: string, expected: string[]]> = [
        ['plain heredoc closed by an indented terminator', 'a = <<EOT\nbody-one\n   EOT\nb = "bare-secret"\n', ['body-one', 'bare-secret']],
        ['plain heredoc closed by a tab-indented terminator', 'a = <<EOT\nbody-one\n\tEOT\nb = "bare-secret"\n', ['body-one', 'bare-secret']],
        ['terminator with trailing spaces', 'a = <<EOT\nbody-one\nEOT  \nb = "bare-secret"\n', ['body-one', 'bare-secret']],
        ['heredoc identifier containing a dash', 'a = <<END-KEY\nbody-one\nEND-KEY\nb = "bare-secret"\n', ['body-one', 'bare-secret']],
        ['CRLF line endings', 'a = <<EOT\r\nbody-one\r\n  EOT\r\nb = "bare-secret"\r\n', ['body-one', 'bare-secret']],
        ['block comment containing # before a value', '/* see #42 */ a = "sec-one"\nb = "sec-two" /* tail */\n', ['sec-one', 'sec-two']],
        ['multi-line block comment containing a quote and a heredoc', '/* it"s\n x = <<EOT\n # */ a = "sec-one"\nb = "sec-two"\n', ['sec-one', 'sec-two']],
        ['comment opener inside a string', 'a = "x /* y"\nb = "sec-two"\n', ['x /* y', 'sec-two']],
        ['block comment opener inside a line comment', '# /* not open\na = "sec-one"\nb = "sec-two"\n', ['sec-one', 'sec-two']],
        ['escaped backslash before n', 'a = "C:\\\\new-pass"\nb = "sec-two"\n', ['C:\\new-pass', 'sec-two']],
        ['unicode escape', 'a = "p\\u0040ss-word"\nb = "sec-two"\n', ['p@ss-word', 'sec-two']],
        ['escaped template markers', 'a = "p$${x}%%{y"\nb = "sec-two"\n', ['p${x}%{y', 'sec-two']],
        ['escaped template marker in a heredoc', 'a = <<EOT\np$${x}\nEOT\nb = "sec-two"\n', ['p${x}', 'sec-two']],
    ];
    for (const [name, content, expected] of ROWS) {
        it(name, () => assert.deepStrictEqual(extractVarFileScalarStrings(content), expected));
    }

    it('warns when a heredoc or block comment is never closed, because later values may not be masked', () => {
        const original = tasks.warning;
        const warnings: string[] = [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- capture warnings for this test
        (tasks as any).warning = (message: string) => { warnings.push(message); };
        try {
            assert.deepStrictEqual(extractVarFileScalarStrings('a = <<EOT\nbody-one\nb = "x-secret"\n'), ['body-one\nb = "x-secret"']);
            assert.deepStrictEqual(extractVarFileScalarStrings('a = "sec-one"\n/* open\nb = "x-secret"\n'), ['sec-one']);
        } finally {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (tasks as any).warning = original;
        }
        assert.strictEqual(warnings.length, 2);
        assert.match(warnings[0], /heredoc/);
        assert.match(warnings[1], /block comment/);
    });
});

describe('secure var-file values are masked in every form the CLI prints', () => {
    function mask(name: string, content: string, refuse: (value: string) => boolean = () => false) {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'var-file-mask-'));
        const file = path.join(dir, name);
        fs.writeFileSync(file, content);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- capture what is registered
        const owner = EnvironmentVariableHelper as any, t = tasks as any;
        const original = { register: owner.registerSecret, warning: t.warning, debug: t.debug };
        const secrets: string[] = [], warnings: string[] = [];
        owner.registerSecret = (value: string) => {
            if (/[\r\n]/.test(value) || refuse(value)) throw new Error('refused');
            secrets.push(value);
        };
        t.warning = (message: string) => { warnings.push(message); };
        t.debug = () => { /* quiet */ };
        try {
            maskSecureVarFileValues(file);
        } finally {
            owner.registerSecret = original.register;
            t.warning = original.warning;
            t.debug = original.debug;
            fs.rmSync(dir, { recursive: true, force: true });
        }
        return { secrets, warnings };
    }

    // What `packer inspect -var-file` (1.16.0) printed between the quotes for this file.
    const PRINTED = String.raw`Sup3r\\nova\"q${'${x}'}%{y}\ttab@é\x01$5`;

    it('registers the value, the printed form and the source text of an HCL literal', () => {
        const source = String.raw`Sup3r\\nova\"q$${'${x}'}%%{y}\ttab\u0040é\u0001$5`;
        const { secrets, warnings } = mask('v.hcl', `p = "${source}"\n`);
        assert.ok(secrets.includes('Sup3r\\nova"q${x}%{y}\ttab@é\x01$5'), 'decoded value');
        assert.ok(secrets.includes(PRINTED), `printed form; got ${JSON.stringify(secrets)}`);
        assert.ok(secrets.includes(source), 'source text');
        assert.deepStrictEqual(warnings, []);
    });

    it('registers the printed form of a JSON value', () => {
        const { secrets } = mask('v.json', JSON.stringify({ p: 'Sup3r\\nova"q' }));
        assert.deepStrictEqual(secrets, ['Sup3r\\nova"q', String.raw`Sup3r\\nova\"q`]);
    });

    it('treats a lone carriage return as a line break', () => {
        const { secrets, warnings } = mask('v.json', JSON.stringify({ p: 'first-part\rsecond-part' }));
        assert.ok(secrets.includes('first-part') && secrets.includes('second-part'), JSON.stringify(secrets));
        assert.deepStrictEqual(warnings, []);
    });

    it('registers the remaining values when one is refused, and says so without printing it', () => {
        const { secrets, warnings } = mask('v.hcl', 'a = "refused-one"\nb = "second-secret"\n', v => v === 'refused-one');
        assert.deepStrictEqual(secrets, ['second-secret']);
        assert.strictEqual(warnings.length, 1);
        assert.ok(!warnings[0].includes('refused-one'));
    });
});
