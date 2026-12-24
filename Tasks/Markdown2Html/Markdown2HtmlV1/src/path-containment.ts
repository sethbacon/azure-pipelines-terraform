import fs = require('fs');
import path = require('path');

/**
 * realpath the deepest existing ancestor of `p`, re-appending any non-existent tail.
 *
 * Presence is decided with lstat, NOT existsSync: existsSync follows the link, so a
 * symlink whose target does not exist yet reads as "nothing here" and was treated as
 * part of the harmless not-yet-created tail. A write to that path then follows the
 * link and creates the target, wherever it points (azure-pipelines-packer#77).
 *
 * Returns undefined when the real location cannot be established -- a dangling or
 * looping symlink, or a component that cannot be read -- so the caller refuses it.
 */
function realpathOfExistingPrefix(p: string): string | undefined {
    let existing = p;
    const tail: string[] = [];
    for (;;) {
        try {
            fs.lstatSync(existing);
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (code !== 'ENOENT' && code !== 'ENOTDIR') return undefined;
            const parent = path.dirname(existing);
            if (parent === existing) return p; // hit the root with no existing ancestor
            tail.unshift(path.basename(existing));
            existing = parent;
            continue;
        }
        try {
            return path.join(fs.realpathSync(existing), ...tail);
        } catch {
            return undefined; // present, but does not resolve
        }
    }
}

/**
 * True when `resolvedPath` is workingDirectory itself or a descendant of it, with
 * symlinks resolved on both sides. A purely lexical check (path.resolve +
 * startsWith) is blind to an in-tree symlink -- one left by a checkout or a prior
 * build step -- whose lexical path stays under base but which points outside, so a
 * write could escape the working directory. Because a write target may not exist
 * yet, the deepest EXISTING ancestor is realpath'd and the not-yet-existent tail
 * (which cannot itself be a symlink) is re-appended. A path that cannot be resolved,
 * such as one through a dangling symlink, is refused.
 */
export function isWithinWorkingDirectory(resolvedPath: string, workingDirectory: string): boolean {
    const base = realpathOfExistingPrefix(path.resolve(workingDirectory || '.'));
    const target = realpathOfExistingPrefix(path.resolve(resolvedPath));
    if (base === undefined || target === undefined) return false;
    // A base that is already a filesystem root (`C:\`, `/`) ends with the separator,
    // so appending another would make every descendant fail the prefix test.
    const prefix = base.endsWith(path.sep) ? base : base + path.sep;
    return target === base || target.startsWith(prefix);
}
