import * as assert from 'assert';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Real-terraform smoke harness (#719). Kept as a SEPARATE suite/CI job from
 * L0.ts's mock-runner suite (not folded into test:coverage) so the normal
 * suite stays terraform-free and fast, and local devs without terraform on
 * PATH still run the mock suite. Requires a real terraform (or tofu) binary
 * on PATH -- see docs/initiatives/smoke-fuzz-testing-plan.md for the full
 * design and rationale.
 *
 * Unlike L0.ts's mock-runner scenarios (where ToolRunner exec answers are
 * keyed by the exact command-line string the code currently emits -- so a
 * WRONG argv shape the test wasn't told to expect is invisible), every
 * scenario here runs a real terraform binary against a real local-backend
 * fixture (Tests/SmokeTests/fixtures/local-data/main.tf) with no mocking at
 * all (TaskMockRunner.run(true)), and asserts on the real exit code and real
 * on-disk artifacts.
 *
 * SMOKE_BINARY=tofu runs the same scenarios with OpenTofu.
 */

/** The value of the fixture's sensitive variable. */
const CANARY = 'smoke-canary-5f3a91';

describe('TerraformTaskV5 Smoke Test Suite (real terraform, #719)', function () {
  this.timeout(60000);

  /** Reads and removes every file the task attached, by attachment type. */
  function takeAttachments(stdout: string): { type: string; text: string }[] {
    return [...stdout.matchAll(/##vso\[task\.addattachment type=([^;\]]+);[^\]]*\](.+)/g)].map(([, type, file]) => {
      const text = fs.readFileSync(file.trim(), 'utf-8');
      fs.unlinkSync(file.trim());
      return { type, text };
    });
  }

  /**
   * Every scenario also proves that the sensitive value of the fixture stays out of
   * the log and of the attachments. `attached` names the attachment to expect and a
   * text it must show, so that an empty digest does not count as a redacted one.
   */
  function runValidations(validator: () => void, tr: ttm.MockTestRunner, attached?: { type: string; shows: string }) {
    try {
      validator();
      const attachments = takeAttachments(tr.stdout);
      assert.deepStrictEqual(attachments.map((a) => a.type), attached ? [attached.type] : []);
      for (const { text } of attachments) {
        assert(text.includes(attached!.shows), `the digest should show ${attached!.shows}: ${text}`);
        assert(!text.includes(CANARY), 'the digest must not contain the sensitive value');
      }
      // The agent reads the commands that register a secret and does not log their value.
      const log = (tr.stdout + tr.stderr).replace(/^##vso\[task\.(?:setsecret|setvariable [^\]]*issecret=true;)\].*$/gm, '');
      assert(!log.includes(CANARY), 'the log must not contain the sensitive value');
    } catch (error) {
      console.log('STDERR', tr.stderr);
      console.log('STDOUT', tr.stdout);
      throw error;
    }
  }

  describe('Regression floor', () => {
    it('#612 plan: user-supplied -out is honored, no task-injected second -out shadows it', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'Regression612Plan.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('Regression612PlanL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-plan-summary', shows: 'smoke-region' });
    });

    it('#612 destroy: user-supplied -out is honored, no task-injected second -out shadows it', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'Regression612Destroy.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('Regression612DestroyL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr);
    });

    it('#613 apply: -json is emitted before the positional saved-plan path, not after', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'Regression613Apply.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('Regression613ApplyL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-apply-summary', shows: 'terraform_data.example' });
    });

    it('#613 stderr-surfacing: a real terraform failure message reaches the thrown error under publishApplyResults', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'Regression613Stderr.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('Regression613StderrL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-apply-summary', shows: '"outcome": "failed"' });
    });

    it('#749 destroy + publishPlanSummary: a real destroy-plan digest is built and the real destroy still succeeds', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'Regression749DestroyPlanSummary.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('Regression749DestroyPlanSummaryL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-plan-summary', shows: 'smoke-region' });
    });
  });

  describe('Baseline command matrix', () => {
    it('plan: no additional options', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselinePlainPlan.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselinePlainPlanL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr);
    });

    it('plan + publishPlanSummary: task-owned tempfile -out', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselinePlanSummary.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselinePlanSummaryL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-plan-summary', shows: 'smoke-region' });
    });

    it('apply: fresh (no saved plan) + publishApplyResults', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselineApplyResults.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselineApplyResultsL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-apply-summary', shows: 'terraform_data.example' });
    });

    it('show: current state + publishStateResults', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselineShowStateResults.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselineShowStateResultsL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr, { type: 'terraform-state-summary', shows: 'smoke-region' });
    });

    it('output -json', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselineOutputJson.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselineOutputJsonL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr);
    });

    it('validate (auth-free)', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselineValidate.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselineValidateL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr);
    });

    it('fmt -check (auth-free)', async () => {
      const tp = path.join(__dirname, 'SmokeTests', 'BaselineFmt.js');
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();

      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        assert(tr.stdOutContained('BaselineFmtL0 should have succeeded.'), 'expected the L0 driver to report success');
      }, tr);
    });
  });
});
