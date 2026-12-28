// SHARED MODULE: byte-identical in the Tests directories of the three installer tasks
// (scripts/check-shared-modules.js).
import * as assert from 'assert';
import * as path from 'path';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import type { Scenario } from './CacheRecheckScenario';

/** One cache hit. It is verified again and passes, unless the row says otherwise. */
export type Row = Scenario & {
    what: string;
    /** The task fails, and the error has this text. */
    fails?: string;
    /** The cached executable is used unverified, and the warning has this text. */
    warns?: string;
    /** Nothing whose URL has this text is requested. */
    never?: string;
};

export const LOGIN_PAGE = '<!DOCTYPE html><html><body>Sign in</body></html>';

export function cacheRecheckSuite(tool: string, rows: Row[]): void {
    describe(`${tool}: a cache hit that has to be verified again, by what the source answers`, function () {
        this.timeout(30000);

        before(() => {
            delete process.env.NODE_OPTIONS;
            (ttm.MockTestRunner.prototype as unknown as { getNodePath: () => string }).getNodePath = () => process.execPath;
        });

        for (const { what, fails, warns, never, ...scenario } of rows) {
            it(what, async () => {
                process.env.SCENARIO = JSON.stringify(scenario);
                const tr = new ttm.MockTestRunner(path.join(__dirname, 'CacheRecheckScenario.js'));
                try {
                    await tr.runAsync();
                } finally {
                    delete process.env.SCENARIO;
                }
                const said = `\nerrors: ${tr.errorIssues.join('\n')}\nwarnings: ${tr.warningIssues.join('\n')}\n${tr.stdout}\n${tr.stderr}`;
                const degraded = tr.warningIssues.filter(w => w.includes('CachedToolReverificationUnavailable'));

                assert.match(tr.stdout, /ReverifyingCachedTool|ForcingOnlineReverification/, `the cache hit was not verified again${said}`);
                assert.strictEqual(tr.succeeded, fails === undefined, said);
                assert.strictEqual(degraded.length, warns === undefined ? 0 : 1, said);
                if (fails !== undefined) assert.ok(tr.errorIssues.some(e => e.includes(fails)), said);
                if (warns !== undefined) assert.ok(degraded[0].includes(warns), said);
                if (never !== undefined) assert.ok(!tr.stdout.split('\n').some(line => line.startsWith('REQUEST ') && line.includes(never)), said);
                // Only a cached executable that was compared with a verified download gets a marker.
                assert.strictEqual(/^WRITTEN .*\.installer-verified\.sha256/m.test(tr.stdout), fails === undefined && warns === undefined, said);
            });
        }
    });
}
