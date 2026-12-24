import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { isWithinWorkingDirectory } from '../src/path-containment';

/**
 * Direct tests for the containment guard. The other tasks that carry this module
 * are held byte-identical to it by scripts/check-shared-modules.js, so one suite
 * covers every copy.
 */
describe('path containment', function () {
    let tmpRoot: string;

    before(function () {
        tmpRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'containment-')));
    });

    after(function () {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    it('accepts a target that does not exist yet, and rejects a sibling directory', function () {
        assert.strictEqual(isWithinWorkingDirectory(path.join(tmpRoot, 'new', 'out.json'), tmpRoot), true);
        assert.strictEqual(isWithinWorkingDirectory(`${tmpRoot}-evil`, tmpRoot), false);
    });

    // Links are created as junctions so these run unprivileged on Windows; the type
    // argument is ignored elsewhere.
    it('rejects a dangling symlink whose missing target is outside (azure-pipelines-packer#77)', function () {
        const link = path.join(tmpRoot, 'dangling-out');
        fs.symlinkSync(path.join(path.dirname(tmpRoot), `${path.basename(tmpRoot)}-not-created`), link, 'junction');
        assert.strictEqual(fs.existsSync(link), false, 'precondition: existsSync follows the link, so it looks absent');
        assert.strictEqual(isWithinWorkingDirectory(link, tmpRoot), false, 'a write here would create the target outside');
        assert.strictEqual(isWithinWorkingDirectory(path.join(link, 'sub', 'out.json'), tmpRoot), false);
    });

    it('rejects a symlink loop instead of throwing', function () {
        const a = path.join(tmpRoot, 'loop-a');
        const b = path.join(tmpRoot, 'loop-b');
        fs.symlinkSync(b, a, 'junction');
        fs.symlinkSync(a, b, 'junction');
        assert.strictEqual(isWithinWorkingDirectory(path.join(a, 'out.json'), tmpRoot), false);
    });

    it('accepts an in-tree symlink whose existing target is also in the tree', function () {
        const real = path.join(tmpRoot, 'real');
        fs.mkdirSync(real);
        fs.symlinkSync(real, path.join(tmpRoot, 'inside'), 'junction');
        assert.strictEqual(isWithinWorkingDirectory(path.join(tmpRoot, 'inside', 'new.json'), tmpRoot), true);
    });
});
