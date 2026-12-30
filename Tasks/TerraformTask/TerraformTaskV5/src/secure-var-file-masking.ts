import tasks = require('azure-pipelines-task-lib/task');
import fs = require('fs');
import { EnvironmentVariableHelper } from '@4cloudguru/pipeline-task-ado';

/**
 * The task manifest documents `secureVarsFile` as THE place to put sensitive
 * variables, but the file's contents were never registered with the agent's
 * secret masker — only the file's on-disk permissions were tightened. The tool
 * echoes variable values in several ordinary situations (HCL validation
 * diagnostics that quote the offending value, `console` evaluation output,
 * TF_LOG/PACKER_LOG debug output — all reachable through this task's own
 * inputs), and any such value printed verbatim would appear unmasked in the
 * build log because nothing ever registered it.
 *
 * This module closes that gap: after the secure file is downloaded, every scalar
 * string value it declares is registered with `tasks.setSecret()` BEFORE the
 * file path is handed to the tool. Parsing is best-effort by design — an
 * unreadable or unparseable file warns and leaves the existing behaviour
 * untouched rather than failing the task.
 */

/**
 * Values shorter than this are not registered. `setSecret` masks every
 * occurrence of a literal substring anywhere in the log, so registering a short
 * token (`"dev"`, `"true"`, `"1.0"`) would blank out unrelated, non-secret log
 * text across the whole run. Real credentials are comfortably longer.
 */
export const MIN_MASKABLE_VALUE_LENGTH = 4;

function collectJsonStrings(node: unknown, out: string[]): void {
    if (typeof node === 'string') {
        out.push(node);
        return;
    }
    if (Array.isArray(node)) {
        for (const item of node) collectJsonStrings(item, out);
        return;
    }
    if (node && typeof node === 'object') {
        // Only VALUES are collected — a variable NAME is not a secret, and
        // masking it would blank out ordinary log text.
        for (const value of Object.values(node as Record<string, unknown>)) collectJsonStrings(value, out);
    }
}

/**
 * Extracts the scalar string values declared by a var file. Handles both
 * supported shapes:
 *   - `*.pkrvars.json` / `*.tfvars.json` — parsed as JSON, every string value at
 *     any nesting depth (including inside lists and maps) is returned;
 *   - `*.pkrvars.hcl` / `*.tfvars` — every double-quoted string literal AND every
 *     heredoc body is returned (in HCL var files, variable NAMES are unquoted, so
 *     a quoted literal is always a value, an element of a list value, or a map
 *     value).
 * Returns an empty array when nothing can be extracted; never throws. Quoted HCL
 * literals that contain an escape are also added to `sourceSpellings` as written,
 * because a diagnostic can quote the source line.
 *
 * The HCL scan is a single left-to-right pass that tracks whether it is inside a
 * quoted literal, rather than a comment-stripping regex pre-pass. A pre-pass has
 * no string awareness, so `password = "abc #def"` was truncated at the `#`; the
 * real secret was then never registered AND the now-unterminated quote paired
 * with the next quote later in the file, registering an unrelated fragment as a
 * secret. Both halves of that failure were silent.
 */
export function extractVarFileScalarStrings(content: string, sourceSpellings: string[] = []): string[] {
    const out: string[] = [];
    const trimmed = content.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
            collectJsonStrings(JSON.parse(trimmed), out);
            return out;
        } catch {
            // Not valid JSON after all — fall through to the HCL scan rather
            // than failing: a `.hcl` file may legitimately start with a block.
        }
    }
    return out.concat(scanHcl(content, sourceSpellings));
}

/**
 * Opens a heredoc: `<<EOT` or `<<-EOT` as the last thing on its line. An HCL
 * identifier may contain dashes. Sticky, so it only matches at the scan position.
 */
const HEREDOC_OPEN = /<<-?([\p{ID_Start}_][\p{ID_Continue}-]*)[ \t]*\r?\n/uy;

/**
 * Scans HCL text once, left to right, returning every quoted string literal and
 * every heredoc body in file order. The rules below are the ones the HCL parser
 * applies; each was checked against `packer inspect -var-file=...`, because any
 * disagreement here leaves a value unmasked without an error:
 *
 *   - `#` and `//` comments run to end of line, and `/* ... *\/` may span lines,
 *     but none of them starts inside a quoted literal;
 *   - a heredoc closes at the first line that equals its terminator once trimmed.
 *     That is true of plain `<<EOT` too, not only the indented `<<-EOT` form;
 *   - a quoted literal cannot span lines, so an unterminated quote is dropped at
 *     end of line instead of pairing with a later one.
 */
function scanHcl(content: string, sourceSpellings: string[]): string[] {
    const out: string[] = [];
    let i = 0;
    while (i < content.length) {
        const ch = content[i];
        const next = content[i + 1];
        if (ch === '"') {
            let end = i + 1;
            while (end < content.length && content[end] !== '"' && content[end] !== '\n') {
                end += content[end] === '\\' && content[end + 1] !== '\n' ? 2 : 1;
            }
            if (content[end] === '"') {
                const literal = content.slice(i + 1, end);
                const value = unescapeHcl(literal);
                out.push(value);
                if (value !== literal) sourceSpellings.push(literal);
                end++;
            }
            i = end;
        } else if (ch === '#' || (ch === '/' && next === '/')) {
            const end = content.indexOf('\n', i);
            i = end === -1 ? content.length : end + 1;
        } else if (ch === '/' && next === '*') {
            const end = content.indexOf('*/', i + 2);
            if (end === -1) {
                tasks.warning('A block comment in the secure variable file is not terminated, so any values after it have NOT been registered with the build log secret masker.');
                return out;
            }
            i = end + 2;
        } else if (ch === '<' && next === '<') {
            HEREDOC_OPEN.lastIndex = i;
            const opened = HEREDOC_OPEN.exec(content);
            if (!opened) {
                i += 2;
                continue;
            }
            // A heredoc body is the idiomatic way to put a PEM key or any other
            // multi-line credential in a var file. The caller registers it line-wise.
            i = HEREDOC_OPEN.lastIndex;
            const body: string[] = [];
            let closed = false;
            while (i < content.length && !closed) {
                const newline = content.indexOf('\n', i);
                const end = newline === -1 ? content.length : newline;
                const bodyLine = content.slice(i, end).replace(/\r$/, '');
                i = end + 1;
                closed = bodyLine.trim() === opened[1];
                if (!closed) body.push(bodyLine);
            }
            // An unterminated heredoc runs to EOF. Register what was read anyway: the
            // file is malformed, but the bytes are still a credential the tool may echo.
            if (!closed) tasks.warning('A heredoc in the secure variable file is not terminated. Everything after it was masked as whole lines, so individual values declared there may appear unmasked in the build log.');
            if (body.length > 0) out.push(unescapeHclTemplate(body.join('\n')));
        } else {
            i++;
        }
    }
    return out;
}

const HCL_ESCAPES: ReadonlyMap<string, string> = new Map([['n', '\n'], ['r', '\r'], ['t', '\t'], ['"', '"'], ['\\', '\\']]);

/** `$${` and `%%{` are how HCL spells a literal `${` and `%{`, in strings and heredocs alike. */
function unescapeHclTemplate(raw: string): string {
    return raw.replace(/([$%])\1\{/g, '$1{');
}

function unescapeHcl(raw: string): string {
    // One pass, so that an escaped backslash is consumed as a unit: replacing the
    // escapes one kind at a time turned `C:\\new` into `C:\` plus a line break.
    return unescapeHclTemplate(raw).replace(
        /\\(?:([nrt"\\])|u([0-9A-Fa-f]{4})|U([0-9A-Fa-f]{8}))/g,
        (match, simple?: string, short?: string, long?: string) => {
            if (simple) return HCL_ESCAPES.get(simple)!;
            const codePoint = parseInt((short ?? long)!, 16);
            return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
        });
}

const DISPLAY_ESCAPES: ReadonlyMap<string, string> = new Map([
    ['\n', '\\n'], ['\r', '\\r'], ['\t', '\\t'], ['"', '\\"'], ['\\', '\\\\'],
    ['\x07', '\\a'], ['\b', '\\b'], ['\f', '\\f'], ['\v', '\\v'],
]);

/**
 * The value as the tool prints it between quotes. `packer inspect` shows
 * `Sup3r\nova` as `"Sup3r\\nova"`, which the masker does not recognise as the
 * decoded value (checked against Packer 1.16.0).
 */
function escapeForDisplay(value: string): string {
    return value.replace(/["\\\x00-\x1f\x7f]/g, ch =>
        DISPLAY_ESCAPES.get(ch) ?? `\\x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);
}

/** Every single-line form in which a value can appear in what terraform prints. */
export function maskableSpellings(values: string[], sourceSpellings: string[]): Set<string> {
    const spellings = new Set<string>();
    const add = (text: string) => {
        const trimmed = text.trim();
        if (trimmed.length >= MIN_MASKABLE_VALUE_LENGTH) spellings.add(trimmed);
    };
    for (const value of values) {
        // A lone carriage return is a line break here too: setSecret refuses it.
        value.split(/\r\n|\n|\r/).forEach(add);
        const displayed = escapeForDisplay(value);
        add(displayed);
        add(displayed.replace(/([$%])\{/g, '$1$1{'));
    }
    sourceSpellings.forEach(add);
    return spellings;
}

/** Registers the values with the secret masker and returns how many spellings it refused. */
function registerSpellings(values: string[], sourceSpellings: string[]): number {
    let failed = 0;
    for (const spelling of maskableSpellings(values, sourceSpellings)) {
        try {
            EnvironmentVariableHelper.registerSecret(spelling);
        } catch {
            // One value must not stop the others, or the task.
            failed++;
        }
    }
    return failed;
}

/**
 * Registers every string inside a value that terraform marked sensitive, line by line. An
 * output can be a key of many lines, or an object with a password in it, and the agent
 * masks only what was registered in the form in which it is printed.
 */
export function maskSensitiveValue(value: unknown): void {
    const values: string[] = [];
    collectJsonStrings(value, values);
    const failed = registerSpellings(values, []);
    if (failed > 0) tasks.warning(`${failed} part(s) of a sensitive output could not be registered with the build log secret masker and may appear unmasked.`);
}

/**
 * Registers every scalar string value declared in the downloaded secure var file
 * with the agent's secret masker.
 *
 * Registration is LINE-WISE: `tasks.setSecret()` throws `LIB_MultilineSecret` on
 * a CR/LF-bearing argument (which would leave the value unregistered entirely),
 * and ADO's masker matches within a single log line anyway, so a heredoc/
 * multi-line value has to be registered a line at a time to actually be masked.
 * Each value is also registered in the escaped form the tool prints.
 *
 * Best-effort: an unreadable or unparseable file warns and returns, preserving
 * the previous behaviour of simply passing the file through to the tool.
 */
export function maskSecureVarFileValues(filePath: string): void {
    let content: string;
    try {
        content = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
        tasks.warning(`Could not read the secure variable file to mask its values; values it contains will NOT be masked in the build log: ${error instanceof Error ? error.message : error}`);
        return;
    }
    const sourceSpellings: string[] = [];
    const values = extractVarFileScalarStrings(content, sourceSpellings);
    if (values.length === 0) {
        // A secure var file that declares no maskable value is the observable
        // signature of an extractor failure as well as of an genuinely
        // value-free file, and this is a control that would otherwise report
        // success while masking nothing. Warn rather than debug: the operator
        // put this file here precisely because they believe it holds secrets.
        tasks.warning('No values could be extracted from the secure variable file, so NOTHING from it has been registered with the build log secret masker. If this file does contain sensitive values, they will appear unmasked in the log if the tool echoes them. Check the file parses as the format its extension implies.');
        return;
    }
    const failed = registerSpellings(values, sourceSpellings);
    if (failed > 0) tasks.warning(`${failed} value(s) from the secure variable file could not be registered with the build log secret masker and may appear unmasked.`);
    tasks.debug(`Registered ${values.length} secure variable file value(s) with the secret masker.`);
}
