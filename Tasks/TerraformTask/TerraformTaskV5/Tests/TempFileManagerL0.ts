import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import { TempFileManager } from '../src/temp-file-manager';

/**
 * Direct unit tests for the temp-file lifecycle extracted in #878 PR 1.
 *
 * These exist in the same PR as the extraction, not as a follow-up, because the
 * error branches below (scrub failure, unlink failure) were the uncovered
 * cluster inside base-terraform-command-handler.js. Measured alone in a small
 * new file rather than averaged into a 2,300-line one, leaving them untested
 * would have put this module under its own 60% floor.
 */
describe('TempFileManager (#878)', function () {
  const origWarning = tasks.warning;
  const origDebug = tasks.debug;
  let warnings: string[] = [];
  let scratch: string;

  beforeEach(() => {
    warnings = [];
    (tasks as unknown as { warning: (m: string) => void }).warning = (m: string) => { warnings.push(m); };
    (tasks as unknown as { debug: (m: string) => void }).debug = () => { };
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'tfm-test-'));
  });

  afterEach(() => {
    (tasks as unknown as { warning: typeof origWarning }).warning = origWarning;
    (tasks as unknown as { debug: typeof origDebug }).debug = origDebug;
    fs.rmSync(scratch, { recursive: true, force: true });
  });

  const writeFile = (name: string): string => {
    const p = path.join(scratch, name);
    fs.writeFileSync(p, 'secret-content');
    return p;
  };

  it('cleanup() scrubs and deletes tracked files', () => {
    const m = new TempFileManager();
    const a = writeFile('a.txt');
    m.track(a);
    m.cleanup();
    assert.strictEqual(fs.existsSync(a), false);
    assert.deepStrictEqual(m.tracked, []);
  });

  it('cleanup() leaves emergency-only files alone, so downstream steps can still read them', () => {
    const m = new TempFileManager();
    const ordinary = writeFile('ordinary.txt');
    const retained = writeFile('retained.json');
    m.track(ordinary);
    m.trackEmergencyOnly(retained);

    m.cleanup();

    assert.strictEqual(fs.existsSync(ordinary), false);
    assert.strictEqual(fs.existsSync(retained), true, 'the emergency-only file must survive a normal step (#650)');
  });

  it('emergencyCleanup() removes both tiers', () => {
    const m = new TempFileManager();
    const ordinary = writeFile('ordinary.txt');
    const retained = writeFile('retained.json');
    m.track(ordinary);
    m.trackEmergencyOnly(retained);

    m.emergencyCleanup();

    assert.strictEqual(fs.existsSync(ordinary), false);
    assert.strictEqual(fs.existsSync(retained), false);
    assert.deepStrictEqual(m.trackedEmergencyOnly, []);
  });

  it('removes tracked directories after their files, on both cleanup paths (#1304)', () => {
    for (const run of ['cleanup', 'emergencyCleanup'] as const) {
      const outer = path.join(scratch, `home-${run}`);
      const inner = path.join(outer, '.oci');
      fs.mkdirSync(inner, { recursive: true });
      const config = path.join(inner, 'config');
      fs.writeFileSync(config, 'secret-content');
      const m = new TempFileManager();
      m.trackDirectory(outer);
      m.trackDirectory(inner);
      m.track(config);
      m[run]();
      assert.strictEqual(fs.existsSync(outer), false, `${run}() must remove the directories once empty`);
    }
  });

  it('never removes a tracked directory that still holds something it did not track', () => {
    const dir = path.join(scratch, 'home');
    fs.mkdirSync(dir);
    const stranger = path.join(dir, 'not-ours');
    fs.writeFileSync(stranger, 'keep');
    const m = new TempFileManager();
    m.trackDirectory(dir);
    m.cleanup();
    assert.strictEqual(fs.readFileSync(stranger, 'utf8'), 'keep');
    assert.ok(warnings.some((w) => w.includes('Failed to remove temp directory')), 'the refusal is surfaced');
  });

  it('is a safe no-op when nothing was tracked, and when a tracked path never existed', () => {
    const m = new TempFileManager();
    assert.doesNotThrow(() => m.emergencyCleanup());
    m.track(path.join(scratch, 'never-created.txt'));
    assert.doesNotThrow(() => m.cleanup());
    assert.strictEqual(warnings.length, 0, 'an absent path is not an error worth warning about');
  });

  it('warns but still unlinks when the scrub fails', () => {
    const m = new TempFileManager();
    const target = writeFile('scrub-fails.txt');
    // Stub the module export rather than an fs primitive: the compiled require()
    // is resolved at call time, so this reliably intercepts scrubFile itself
    // regardless of which fs calls it happens to make.
    const secureTemp = require('@4cloudguru/pipeline-task-ado');
    const origScrub = secureTemp.scrubFile;
    secureTemp.scrubFile = () => { throw new Error('scrub boom'); };
    try {
      m.track(target);
      m.cleanup();
    } finally {
      secureTemp.scrubFile = origScrub;
    }

    assert.strictEqual(fs.existsSync(target), false, 'a scrub failure must not skip the unlink -- the file still has to go');
    assert.ok(warnings.some((w) => /Failed to scrub temp file/.test(w)), `expected a scrub warning; got: ${warnings.join(' | ')}`);
  });

  it('warns and continues to the next file when an unlink fails', () => {
    const m = new TempFileManager();
    const doomed = writeFile('doomed.txt');
    const survivor = writeFile('survivor.txt');
    const origUnlink = fs.unlinkSync;
    (fs as unknown as { unlinkSync: (p: string) => void }).unlinkSync = (p: string) => {
      if (p === doomed) throw new Error('unlink boom');
      origUnlink(p);
    };
    try {
      m.track(doomed);
      m.track(survivor);
      m.cleanup();
    } finally {
      (fs as unknown as { unlinkSync: typeof origUnlink }).unlinkSync = origUnlink;
    }

    assert.ok(warnings.some((w) => /Failed to clean up temp file/.test(w)), 'a leftover credential file must be surfaced above debug');
    assert.strictEqual(fs.existsSync(survivor), false, 'one failure must not abort cleanup of the remaining files');
  });

  it('a tracked tree goes with everything in it, scrubbed first, and links are not followed', () => {
    const m = new TempFileManager();
    const outside = writeFile('outside.txt');
    const tree = path.join(scratch, 'tree');
    fs.mkdirSync(path.join(tree, 'a', 'b'), { recursive: true });
    fs.writeFileSync(path.join(tree, 'a', 'b', 'secret'), 'secret');
    if (process.platform !== 'win32') {
      fs.symlinkSync(outside, path.join(tree, 'link'));
      fs.symlinkSync(scratch, path.join(tree, 'a', 'dirlink'));
    }
    const scrubbed: string[] = [];
    const secureTemp = require('@4cloudguru/pipeline-task-ado');
    const origScrub = secureTemp.scrubFile;
    secureTemp.scrubFile = (p: string) => { scrubbed.push(p); origScrub(p); };
    try {
      m.trackTree(tree);
      m.trackTree(path.join(tree, 'never-created'));
      m.cleanup();
    } finally {
      secureTemp.scrubFile = origScrub;
    }
    assert.deepStrictEqual(scrubbed, [path.join(tree, 'a', 'b', 'secret')]);
    assert.strictEqual(fs.existsSync(tree), false);
    assert.strictEqual(fs.readFileSync(outside, 'utf8'), 'secret-content', 'a file outside the tree must stay as it is');
    assert.deepStrictEqual(warnings, []);

    fs.mkdirSync(tree);
    m.cleanup();
    assert.strictEqual(fs.existsSync(tree), true, 'a finished cleanup must forget the tree');
    fs.rmdirSync(tree);
  });

  it('a tree that cannot be removed is reported, and the others still go', () => {
    const m = new TempFileManager();
    const trees = ['t1', 't2'].map(name => path.join(scratch, name));
    for (const tree of trees) fs.mkdirSync(tree);
    const origRm = fs.rmSync;
    (fs as unknown as { rmSync: unknown }).rmSync = (p: string, o: fs.RmOptions) => { if (p === trees[0]) throw new Error('busy'); origRm(p, o); };
    try {
      trees.forEach(tree => m.trackTree(tree));
      m.emergencyCleanup();
    } finally {
      (fs as unknown as { rmSync: unknown }).rmSync = origRm;
    }
    assert.deepStrictEqual(trees.map(tree => fs.existsSync(tree)), [true, false]);
    assert.ok(warnings.some(w => /Failed to remove temp directory .*busy/.test(w)));
  });

  it('hands out copies, so an observer cannot register a file by mutating the view', () => {
    const m = new TempFileManager();
    m.track('/tmp/one');
    (m.tracked as string[]).push('/tmp/injected');
    assert.deepStrictEqual(m.tracked, ['/tmp/one']);
  });
});
