import { TerraformToolHandler, ITerraformToolHandler, getBinaryName, resolveToolPath } from './terraform';
import { ToolRunner, IExecOptions } from 'azure-pipelines-task-lib/toolrunner';
import { TerraformBaseCommandInitializer, TerraformAuthorizationCommandInitializer } from './terraform-commands';
import { writeSecretFile, tightenFilePermissions, readUrlInput } from '@4cloudguru/pipeline-task-ado';
import { TempFileManager } from './temp-file-manager';
import {
    ArgumentBuilder,
    splitNonEmptyLines,
    hasPositionalCommandArg,
    extractOutFlagPath,
    commandOptionsContainsJsonFlag,
    assertNotAnOption,
} from './argument-builder';
import { CommandExecutor, OutputTooLargeError } from './command-executor';
import { ResultsPublisher } from './results-publisher';
import { POLICY_RESULT_COMMANDS, PolicyEnforcement, preparePolicyEnforcement } from './policy-enforcement';
import { buildPlanDigest } from './results/plan-digest';
import { buildStateDigest } from './results/state-digest';
import { maskHasSensitiveLeaf } from './results/redact';
import { scrubSecrets } from './results/secret-scrub';
import { knownSecretValues } from './known-secrets';
import tasks = require('azure-pipelines-task-lib/task');
import fs = require('fs');
import path = require('path');
import { randomUUID as uuidV4 } from 'crypto';
import os = require('os');

// Digest provenance helpers moved to `src/results-publisher.ts` (#878);
// re-exported so this module's exported surface is unchanged.
export { getTaskVersion, relativeWorkingDirectoryForDigest } from './results-publisher';

// Argument construction moved to `src/argument-builder.ts` (#878). These are
// re-exported because Tests/ and generic-terraform-command-handler.ts import them
// from here; the entry point is preserved so this refactor stays behaviour-only.
export {
    ArgumentBuilder,
    RESOURCE_ADDRESS_RE,
    splitNonEmptyLines,
    parseVarFileTokens,
    parseTargetTokens,
    splitCommandOptions,
    hasPositionalCommandArg,
    extractOutFlagPath,
    commandOptionsContainsJsonFlag,
} from './argument-builder';

// `warnIfSensitiveOutputs`'s sensitivity detection is the SAME predicate the WP-1
// redaction core applies (design §5.2.7): rather than re-derive it here (the
// detection-vs-redaction drift class, #446), it is defined ONCE in
// `src/results/redact.ts` beside `redactNode` and re-exported here so existing
// importers (Tests/MaskHasSensitiveLeafL0.ts) keep their entry point.
export { maskHasSensitiveLeaf };



// Capture-size ceilings moved to `src/command-executor.ts` (#878).
// MAX_CAPTURED_STDOUT_BYTES is re-exported because Tests/ExecStdoutCaptureL0.ts
// imports it from here.
export { MAX_CAPTURED_STDOUT_BYTES, MAX_CAPTURED_MESSAGE_BYTES } from './command-executor';

/**
 * Single abstract base carrying every terraform sub-command (init/plan/apply/...)
 * plus the auth plumbing shared by all provider handlers. The size is a
 * deliberate cohesion trade-off: the provider subclasses (azure/aws/gcp/oci/hcp/
 * generic) override only handleBackend()/handleProvider() and inherit one identical
 * command-execution path, which is exactly what keeps provider behavior consistent.
 *
 * #878's decomposition is COMPLETE and was deliberately stopped here. Extracted:
 * temp-file lifecycle ({@link TempFileManager}), argv/flag building
 * ({@link ArgumentBuilder}), command execution ({@link CommandExecutor}) and
 * results publishing ({@link ResultsPublisher}) — 2302 lines down to ~1390.
 *
 * THE REMAINING SIZE IS A DECISION, NOT A BACKLOG ITEM. Roughly two thirds of
 * what is left is the sixteen per-command implementations, and moving those into
 * their own modules is not a free refactor: every one of them reaches for members
 * that are `protected` today — createBaseCommand, createAuthCommand,
 * getCommandOptions, terraformToolHandler, commandExecutor, argumentBuilder,
 * handleProvider, the afterInit/afterPlanFileWritten hooks. A command in its own
 * file needs all of them PUBLIC, and a `CommandContext` interface does not avoid
 * that, because a TypeScript interface cannot carry protected members.
 *
 * So the trade is: a smaller file, in exchange for widening the public API of the
 * class that owns credential handling, temp-file tracking and auth-scheme
 * validation. That was weighed and declined — the narrow surface is worth more
 * than the line count. Do not "finish" #878 by splitting the commands out without
 * re-opening that decision first.
 *
 * A second, mechanical reason to leave it: ten test suites read THIS FILE as
 * source text and assert on its contents, and HardenedTempWritesClassL0 hard-codes
 * `{ file: '…/base-terraform-command-handler.ts', fn: 'plan (raw
 * terraform-plan-results attachment)' }`. A scanner left pointing at this file
 * after its subject moved keeps passing while asserting nothing — which is a
 * silently disarmed guard, not a failing test. Any future move here has to
 * re-point each scanner AND confirm it then fails against the file it no longer
 * belongs to.
 */
export abstract class BaseTerraformCommandHandler {
    providerName: string;
    terraformToolHandler: ITerraformToolHandler;
    backendConfig: Map<string, string>;
    // The only mutable state this class had, now owned by its own collaborator (#878).
    protected readonly tempFileManager = new TempFileManager();
    // Argv construction, likewise (#878). It needs the temp-file manager because a
    // downloaded secure var file must be recorded for later scrubbing.
    protected readonly argumentBuilder = new ArgumentBuilder(this.tempFileManager);
    // Command execution, timeouts and failure formatting (#878). Stateless, so
    // the subclasses that call execWithTimeout share this instance harmlessly.
    protected readonly commandExecutor = new CommandExecutor();
    // Turning command output into attachments, variables, files and warnings
    // (#878). Takes the temp-file manager so a strict sensitivity failure can
    // register the cleartext file it just inspected before throwing.
    protected readonly resultsPublisher = new ResultsPublisher(this.tempFileManager);

    abstract handleBackend(terraformToolRunner: ToolRunner): Promise<void>;
    abstract handleProvider(command: TerraformAuthorizationCommandInitializer): Promise<void>;

    /**
     * Configures this handler's cloud credentials as environment variables
     * ONLY — never `-backend-config` args, never a tool-runner argument — so a
     * *different* cloud's state backend can authenticate on a state-accessing
     * command (plan/apply/destroy/refresh/import/output/state/workspace/
     * forceunlock). Invoked by ParentCommandHandler when `backend-detection.ts`
     * finds the initialized backend is a managed cloud backend that differs from
     * the `provider` input, or that needs an identity the provider pass will not
     * supply (a separate gcs connection; any native oci backend) — never during
     * `init` (handleBackend already owns backend auth there). Implementations
     * that have no cloud identity to inject (generic/local) are no-ops.
     */
    abstract configureBackendCredentials(): Promise<void>;

    /**
     * Hook invoked after `terraform init`'s `execAsync` SETTLES — whether it
     * resolved or rejected. `init()` below runs this from a `finally` around
     * that `execAsync` (#675 follow-up): `execAsync` is called with no
     * `ignoreReturnCode`, so a non-zero exit REJECTS the promise, and a bare
     * `await this.afterInit()` placed only after it (the pre-fix shape) would
     * never run once the backend was configured but a later phase of init
     * (e.g. provider install) failed — silently skipping any default-secure
     * hardening of whatever init already wrote to disk before failing.
     * `initFailed` is true on the reject path, so an override can go
     * best-effort/warn there (never mask init's own error, which `init()`
     * always re-throws unchanged after this hook returns) while staying
     * fail-closed (throwing) on the success path. No-op by default; overridden
     * by the OCI handler (#675) to default-secure the OCI PAR bearer
     * credential `terraform init` caches into `.terraform/terraform.tfstate`,
     * independent of the separate opt-in `cleanupOCIBackendCache` flag (which
     * instead governs that same cache's full scrub+delete via the ordinary
     * tempFiles/cleanupTempFiles path).
     */
    protected async afterInit(_initFailed: boolean): Promise<void> {
        // No-op by default — see TerraformCommandHandlerOCI.afterInit override.
    }

    /** Whether a saved plan file that others can read must fail the step instead of causing a warning. */
    protected readonly planFileHoldsBackendCredential: boolean = false;

    /**
     * Restricts a saved plan file to the agent's user, also when the command that wrote it
     * failed. It holds variables, sensitive values and the backend configuration in clear
     * text (#675, #1379). `planFile` can be the user's own `-out=`, which terraform
     * resolves against its working directory.
     */
    protected async afterPlanFileWritten(planFile: string, workingDirectory: string, commandFailed: boolean): Promise<void> {
        const planFilePath = path.resolve(workingDirectory, planFile);
        if (!fs.existsSync(planFilePath)) {
            // After a failed command that is normal. After a successful one, this path is
            // not the one terraform wrote to (#875).
            if (!commandFailed) tasks.warning(tasks.loc('PlanFileNotFound', planFilePath));
            return;
        }
        try {
            tightenFilePermissions(planFilePath);
        } catch (error) {
            if (this.planFileHoldsBackendCredential && !commandFailed) throw error;
            tasks.warning(tasks.loc('PlanFileNotRestricted', planFilePath, error instanceof Error ? error.message : String(error)));
        }
    }

    /**
     * Hook invoked by the state-touching commands that reach NEITHER
     * `handleBackend()` (init) NOR `handleProvider()` (plan/apply/destroy/
     * refresh/import/output/show/custom): `workspace`, `state` and
     * `forceUnlock` run terraform against the working directory with no
     * provider auth of their own, so any per-step backend-credential
     * housekeeping a provider handler registers from those two entry points
     * was unreachable from them (#675, option 3).
     *
     * "State-touching" is not a fresh judgement here: it is
     * {@link STATE_COMMANDS} in `parent-handler.ts`, which already classifies
     * `workspace`/`state`/`forceunlock` as commands that read or write remote
     * state (and already excludes `validate`/`fmt`/`get`/`test`, which never
     * touch the backend and therefore never cause the credential cache to be
     * written or re-read). Called BEFORE the tool runs, so a command that
     * fails still leaves the registration in place for the parent handler's
     * `finally` cleanup.
     *
     * No-op by default; overridden by the OCI handler (#675) to register the
     * opt-in `cleanupOCIBackendCache` scrub of the PAR bearer credential
     * `terraform init` caches in `<workingDirectory>/.terraform/terraform.tfstate`,
     * so an operator whose LAST command against a working directory is
     * `state`/`workspace`/`forceunlock` gets the same scrub the input already
     * promises for `apply`/`destroy`. Changes no default: the OCI override is
     * itself gated on the (default-off) `cleanupOCIBackendCache` input.
     */
    protected async onStateTouchingCommand(_workingDirectory: string): Promise<void> {
        // No-op by default — see TerraformCommandHandlerOCI.onStateTouchingCommand override.
    }

    constructor() {
        this.providerName = "";
        this.terraformToolHandler = new TerraformToolHandler(tasks);
        this.backendConfig = new Map<string, string>();
    }

    // --- Helper methods to reduce duplication ---

    /** Authorization schemes accepted for every provider's backend/environment auth-scheme inputs. */
    protected static readonly VALID_AUTH_SCHEMES = ["ServiceConnection", "WorkloadIdentityFederation"] as const;

    /**
     * Validates a provider's `*AuthScheme*` input against {@link VALID_AUTH_SCHEMES}.
     * Shared by the AWS/GCP/OCI handlers (previously copy-pasted verbatim in each) so
     * a future scheme addition/typo can't diverge silently between otherwise-parallel
     * providers.
     */
    protected validateAuthScheme(scheme: string, inputName: string): void {
        if (!(BaseTerraformCommandHandler.VALID_AUTH_SCHEMES as readonly string[]).includes(scheme)) {
            throw new Error(`Unrecognized authorization scheme '${scheme}' for input '${inputName}'. Valid values: ${BaseTerraformCommandHandler.VALID_AUTH_SCHEMES.join(", ")}`);
        }
    }

    /**
     * Reads and validates a `*AuthScheme*` input in one call: defaults to
     * "ServiceConnection" when omitted, then validates via
     * {@link validateAuthScheme}. This exact "read input, default, validate"
     * shape was previously copy-pasted verbatim at 7 call sites across the
     * AWS/GCP/OCI handlers (issue #682) -- centralized here so a future change
     * to the default value or validation call shape has one place to update.
     */
    protected resolveAuthScheme(inputName: string): string {
        const scheme = tasks.getInput(inputName, false) || "ServiceConnection";
        this.validateAuthScheme(scheme, inputName);
        return scheme;
    }

    /** Terraform Policy state of the command this handler is running (see policy-enforcement.ts). */
    private policyEnforcement = PolicyEnforcement.inactive;

    /**
     * Adds the `policyPaths` input's `-policies` flags to a freshly created init,
     * plan, apply or destroy tool runner and starts watching its output, after
     * refusing a run whose policies could not be enforced. Must be called before
     * any positional argument is added: Terraform stops reading flags at the first
     * one, so a `-policies` after a saved plan file would be rejected.
     *
     * `options` is the free text that can carry a `-policies` of its own:
     * commandOptions, and for `custom` the command text as well.
     */
    protected applyPolicies(command: string, terraformTool: ToolRunner, options?: string): void {
        this.policyEnforcement = preparePolicyEnforcement(
            command, options ?? this.getCommandOptions(), this.getWorkingDirectory(), getBinaryName(tasks));
        this.argumentBuilder.applyTokens(terraformTool, [...this.policyEnforcement.tokens]);
        this.policyEnforcement.watch(terraformTool);
    }

    /**
     * True when this plan, apply or destroy asked for policies and for their
     * results (`publishPolicyResults`). Terraform only reports policy outcomes as
     * data in its `-json` stream, so such a run is given `-json` and its console
     * output becomes each event's one-line message instead of the human rendering.
     */
    private wantsPolicyResults(): boolean {
        return this.policyEnforcement.active && tasks.getBoolInput("publishPolicyResults", false);
    }

    /**
     * Runs a tool that was given `-json` silently, echoing each event's `@message`
     * as it arrives (the same console treatment `publishApplyResults` gives apply).
     * Never rejects on a non-zero exit: `details` is what the caller's failure
     * message should carry, since nothing else of Terraform's error reaches the log.
     */
    private async execJsonEchoingMessages(terraformTool: ToolRunner, cwd: string): Promise<{ code: number; details: string[] }> {
        const output = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
            cwd,
            silent: true,
            ignoreReturnCode: true,
        }, undefined, line => this.resultsPublisher.echoApplyMessageLine(line));
        const stderr = output.stderr.trim();
        return {
            code: output.code,
            details: [...this.resultsPublisher.extractApplyErrorDiagnostics(output.stdout), ...(stderr ? [stderr] : [])],
        };
    }

    protected getWorkingDirectory(): string {
        return tasks.getInput("workingDirectory") || '';
    }

    protected getServiceName(): string {
        return `environmentServiceName${this.getServiceProviderNameFromProviderInput()}`;
    }

    protected getCommandOptions(): string | undefined {
        return readUrlInput("commandOptions") || undefined;
    }

    protected createAuthCommand(commandName: string, additionalArgs?: string): TerraformAuthorizationCommandInitializer {
        return new TerraformAuthorizationCommandInitializer(
            commandName,
            this.getWorkingDirectory(),
            tasks.getInput(this.getServiceName(), true)!,
            additionalArgs
        );
    }

    protected createBaseCommand(commandName: string, additionalArgs?: string): TerraformBaseCommandInitializer {
        return new TerraformBaseCommandInitializer(
            commandName,
            this.getWorkingDirectory(),
            additionalArgs
        );
    }

    /**
     * Tracks a temp path for scrub+delete. Kept on the base class because three
     * cloud subclasses register their own credential files through it.
     */
    protected trackTempFile(filePath: string): void {
        this.tempFileManager.track(filePath);
    }

    /** Tracks a directory holding tracked temp files, removed once they are. */
    protected trackTempDirectory(dirPath: string): void {
        this.tempFileManager.trackDirectory(dirPath);
    }

    /** Tracks a directory of the task's own that another program fills; removed with everything in it. */
    protected trackTempTree(dirPath: string): void {
        this.tempFileManager.trackTree(dirPath);
    }

    /** End-of-step cleanup (normal completion). */
    public cleanupTempFiles(): void {
        this.tempFileManager.cleanup();
    }

    /**
     * Cancellation cleanup (SIGTERM/SIGINT/uncaughtException, via
     * ParentCommandHandler.emergencyCleanup). Must stay synchronous: it runs from
     * a process-level signal handler, where a returned promise would not be
     * awaited before the process exits.
     */
    public emergencyCleanupTempFiles(): void {
        this.tempFileManager.emergencyCleanup();
    }


    /**
     * Regex patterns anchored to typical `terraform providers` output format.
     * Matches lines like: `provider[registry.terraform.io/hashicorp/aws]`
     */
    private static readonly PROVIDER_PATTERNS: ReadonlyMap<string, RegExp> = new Map([
        ["aws", /provider\[.*\/aws\s*\]/i],
        ["azurerm", /provider\[.*\/azurerm\s*\]/i],
        ["google", /provider\[.*\/google\s*\]/i],
        ["oracle", /provider\[.*\/oci\s*\]/i],
    ]);

    public async warnIfMultipleProviders(): Promise<void> {
        try {
            const binaryName = getBinaryName(tasks);
            const toolPath = resolveToolPath(tasks, binaryName);

            const terraformToolRunner: ToolRunner = tasks.tool(toolPath);
            terraformToolRunner.arg("providers");
            const commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformToolRunner, {
                cwd: this.getWorkingDirectory()
            });

            const countProviders = [...BaseTerraformCommandHandler.PROVIDER_PATTERNS.values()]
                .filter(regex => regex.test(commandOutput.stdout)).length;

            tasks.debug(countProviders.toString());
            if (countProviders > 1) {
                tasks.warning("Multiple provider blocks specified in the .tf files in the current working directory.");
            }
        } catch (error) {
            tasks.debug(`Multiple provider check failed (non-fatal): ${String(error)}`);
        }
    }

    protected applyBackendConfig(terraformToolRunner: ToolRunner): void {
        for (const [key, value] of this.backendConfig.entries()) {
            terraformToolRunner.arg(`-backend-config=${key}=${value}`);
        }
    }

    public getServiceProviderNameFromProviderInput(): string {
        const provider: string = tasks.getInput("provider", true)!;

        switch (provider) {
            case "azurerm": return "AzureRM";
            case "aws": return "AWS";
            case "gcp": return "GCP";
            case "oci": return "OCI";
            default: throw new Error(`Unknown provider: ${provider}`);
        }
    }

    public async executeCommand(command: string): Promise<number> {
        // A Map, not an object literal: `command` is a task input, and an object
        // literal keyed by it resolves `constructor` to Object -- truthy, callable,
        // and therefore straight past the not-found guard below (#884/#897 class).
        const commands = new Map<string, () => Promise<number>>([
            ['init', () => this.init()],
            ['validate', () => this.validate()],
            ['plan', () => this.plan()],
            ['apply', () => this.apply()],
            ['destroy', () => this.destroy()],
            ['show', () => this.show()],
            ['output', () => this.output()],
            ['custom', () => this.custom()],
            ['workspace', () => this.workspace()],
            ['state', () => this.state()],
            ['fmt', () => this.fmt()],
            ['test', () => this.test()],
            ['get', () => this.get()],
            ['import', () => this.import()],
            ['forceunlock', () => this.forceUnlock()],
            ['refresh', () => this.refresh()],
        ]);
        const fn = commands.get(command);
        if (!fn) {
            throw new Error(`Invalid command: ${command}. Valid: ${[...commands.keys()].join(', ')}`);
        }
        let code: number;
        try {
            code = await fn();
        } finally {
            // Also on failure: a run a mandatory policy stopped is the one whose
            // results matter most.
            if (POLICY_RESULT_COMMANDS.has(command) && this.wantsPolicyResults()) {
                this.policyEnforcement.flush();
                this.resultsPublisher.publishPolicyResults(command, this.policyEnforcement.events, this.policyEnforcement.droppedEvents);
            }
        }
        // Terraform exits successfully from plan, apply and destroy even when its
        // policy engine never started; a run that asked for policies must not.
        this.policyEnforcement.verify(command);
        return code;
    }

    // --- Command implementations ---

    public async init(): Promise<number> {
        let commandOptions = this.getCommandOptions();

        if (tasks.getBoolInput("lockfileReadonly", false)) {
            commandOptions = commandOptions ? `-lockfile=readonly ${commandOptions}` : '-lockfile=readonly';
        }

        const initCommand = new TerraformBaseCommandInitializer(
            "init",
            this.getWorkingDirectory(),
            commandOptions
        );

        const terraformTool = this.terraformToolHandler.createToolRunner(initCommand);
        this.applyPolicies("init", terraformTool);
        await this.handleBackend(terraformTool);

        // #675 follow-up: afterInit() must run whether this execAsync resolves
        // OR rejects. There is no `ignoreReturnCode` here, so a non-zero exit
        // (e.g. the backend configured successfully but a later provider-install
        // phase failed) REJECTS the promise -- a bare `await this.afterInit()`
        // placed only after it (the pre-fix shape) would then never run, even
        // though the backend-configuration phase already wrote whatever
        // afterInit() needs to harden. The `finally` guarantees afterInit() always
        // runs; the original error (if any) is re-thrown unchanged afterward so
        // init's own failure is never masked or replaced.
        let result: number | undefined;
        let initError: unknown;
        try {
            result = await this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
                cwd: initCommand.workingDirectory
            });
        } catch (error) {
            initError = error;
        } finally {
            await this.afterInit(initError !== undefined);
        }

        if (initError !== undefined) {
            throw initError;
        }

        return result!;
    }

    public async show(): Promise<number> {
        const outputTo = tasks.getInput("outputTo");
        const outputFormat = tasks.getInput("outputFormat");
        const commandOptions = this.getCommandOptions();

        let cmd: string;
        if (outputFormat === "json") {
            cmd = commandOptions ? `-json ${commandOptions}` : `-json`;
        } else {
            cmd = commandOptions ? commandOptions : ``;
        }

        const showCommand = this.createAuthCommand("show", cmd);
        const terraformTool = this.terraformToolHandler.createToolRunner(showCommand);
        await this.handleProvider(showCommand);

        let result: number;
        if (outputTo === "console") {
            // #492 follow-up (audit id0): `show -json` cleartext must never reach
            // the console unredacted-and-unwarned the way the file branch below
            // already guards against -- capture silently first (never a raw
            // execAsync, which would mirror the child's stdout before we can
            // inspect it), run the SAME sensitive-value detection the file path
            // uses, and only THEN echo. Under the opt-in failOnSensitiveOutputs,
            // warnIfSensitiveOutputs throws before anything is echoed, so the
            // console path fully PREVENTS the leak rather than merely warning
            // after the fact (there is no file to clean up here, unlike the file
            // branch, since nothing has touched disk).
            const commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
                cwd: showCommand.workingDirectory,
            });
            if (outputFormat === "json") {
                this.resultsPublisher.warnIfSensitiveOutputs(commandOutput.stdout, undefined, true);
            }
            // #869: route through echoSafeConsoleLine, same as plan()/apply() --
            // captured show output can carry provider/module/remote-state text, and
            // an unneutralized leading `##vso[...]`/`##[...]` line would otherwise
            // forge an ADO logging command.
            this.resultsPublisher.echoSafeConsoleLine(commandOutput.stdout);
            if (commandOutput.stderr.trim()) {
                tasks.debug(commandOutput.stderr.trim());
            }
            result = commandOutput.code;
        } else if (outputTo === "file") {
            // NO working-directory containment here, deliberately (rd#123 finding 3,
            // whose recommendation offers "or document why containment is omitted").
            // `filename` is an operator-supplied input, not content-derived, and
            // task.json's own help text tells operators to point it OUTSIDE any
            // published directory ("an absolute path under $(Agent.TempDirectory)")
            // precisely so a sensitive `show -json` is not swept into an artifact.
            // Containing it here would force that output back inside the working
            // directory and defeat the documented guidance.
            const showFilePath = path.resolve(showCommand.workingDirectory, tasks.getInput("filename") || '');
            // ignoreReturnCode mirrors packer's build()/fix() fix (#202/#203, same
            // class): without it a non-zero `terraform show` REJECTS here and the
            // already-captured stdout is discarded, so the file the operator asked
            // for is never written and showFilePath is never exported -- even
            // though the output exists. The non-zero code is re-surfaced as an
            // explicit failure below, after the file and variable are in place.
            const commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
                cwd: showCommand.workingDirectory,
                ignoreReturnCode: true,
            });

            this.resultsPublisher.writeCommandOutputFile(showFilePath, commandOutput.stdout);
            const safeShowFilePath = this.resultsPublisher.sanitizeOutputVariableValue(showFilePath);
            if (safeShowFilePath) {
                tasks.setVariable('showFilePath', safeShowFilePath, false, true);
            } else {
                tasks.warning(`showFilePath '${showFilePath}' failed output-variable validation (length/printable-ASCII); skipping the showFilePath output variable.`);
            }

            // Detect destroy changes in JSON plan output
            if (outputFormat === "json") {
                this.resultsPublisher.detectDestroyChanges(commandOutput.stdout);
                const check = this.resultsPublisher.warnIfSensitiveOutputs(commandOutput.stdout, showFilePath, true);
                // #802: a `show -json` file lands at the operator-chosen `filename`
                // (by default inside the working directory, unlike output()'s
                // Agent.TempDirectory temp file), so a "publish the working directory"
                // artifact step could sweep up its cleartext sensitive values. Mirror
                // output()'s #650 handling: scrub and delete it when the step ends,
                // unless the operator opts out (cleanupShowFileIfSensitive, default
                // true) because a later step in the SAME job still has to read it; it
                // is then removed only on a cancellation. A document that could not be
                // checked is handled like a sensitive one.
                if (check !== 'clean') {
                    if (tasks.getBoolInput('cleanupShowFileIfSensitive', false)) {
                        this.tempFileManager.track(showFilePath);
                    } else {
                        this.tempFileManager.trackEmergencyOnly(showFilePath);
                    }
                }
            }

            result = commandOutput.code;
            if (result !== 0) {
                // Re-raised only now that the output file and showFilePath exist
                // (#202/#203 class): failing is still the right outcome, losing the
                // captured output on the way there was not.
                throw new Error(`Terraform show failed with exit code ${result}.`);
            }
        } else {
            throw new Error("Invalid outputTo value. Must be 'console' or 'file'.");
        }

        // Structured state-inventory path (Phase 5 §5.5): publishStateResults is a
        // NEW opt-in input, so this never runs (and therefore never changes the
        // command line or behavior above) unless it is explicitly set -- the
        // strongest backward-compat guarantee, mirroring publishPlanSummary's own
        // gating. When set, and this show has no plan-file positional argument
        // (hasPositionalCommandArg -- a positional token means this is a planfile
        // show instead, which the existing sensitive-output/destroy-change
        // detection above already covers and which this path leaves untouched),
        // run a SEPARATE `terraform show -json` of the CURRENT state (mirroring
        // publishPlanSummaryAttachment's independent `show -json` call) and attach
        // the redacted StateDigest. Runs after the primary command above so a
        // failing primary command's throw is never masked by this attachment.
        const publishStateResults = tasks.getInput("publishStateResults");
        if (publishStateResults && !hasPositionalCommandArg(commandOptions)) {
            const tempDir = tasks.getVariable("Agent.TempDirectory") || os.tmpdir();
            await this.publishStateSummaryAttachment(showCommand.workingDirectory, publishStateResults, tempDir);
        }

        return result;
    }

    public async output(): Promise<number> {
        const rawCommandOptions = this.getCommandOptions();
        const commandOptions = rawCommandOptions ? `-json ${rawCommandOptions}` : `-json`

        const outputCommand = this.createAuthCommand("output", commandOptions);
        const terraformTool = this.terraformToolHandler.createToolRunner(outputCommand);
        await this.handleProvider(outputCommand);

        // #492: the -json file carries every output's real value in cleartext
        // (including ones declared `sensitive = true`), so write it under
        // Agent.TempDirectory -- which the agent purges at job end -- instead of
        // the repo working directory, where a naive "publish the working
        // directory" artifact step would sweep it up and a self-hosted agent
        // would retain it across jobs. Downstream steps read the location from
        // the `jsonOutputVariablesPath` output variable (the documented
        // contract), so the relocation is transparent to them.
        const outputFileDirectory = tasks.getVariable("Agent.TempDirectory") || os.tmpdir();
        const jsonOutputVariablesFilePath = path.join(outputFileDirectory, `output-${uuidV4()}.json`);
        // Same #202/#203 class as show()/custom(): a rejecting exec would discard
        // the captured stdout before it is written and before
        // jsonOutputVariablesPath is exported. Capture the code, persist, then fail.
        const commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
            cwd: outputCommand.workingDirectory,
            ignoreReturnCode: true,
        });

        this.resultsPublisher.writeCommandOutputFile(jsonOutputVariablesFilePath, commandOutput.stdout);
        const safeOutputVariablesPath = this.resultsPublisher.sanitizeOutputVariableValue(jsonOutputVariablesFilePath);
        if (safeOutputVariablesPath) {
            tasks.setVariable('jsonOutputVariablesPath', safeOutputVariablesPath, false, true);
        } else {
            tasks.warning(`jsonOutputVariablesPath '${jsonOutputVariablesFilePath}' failed output-variable validation (length/printable-ASCII); skipping the jsonOutputVariablesPath output variable.`);
        }
        const hasSensitiveOutputs = this.resultsPublisher.warnIfSensitiveOutputFile(commandOutput.stdout, jsonOutputVariablesFilePath);

        // #650: a file containing sensitive output values is auto-registered for
        // NORMAL-completion scrub+delete (cleanupOutputFileIfSensitive, default
        // true) even when the general-purpose cleanupOutputFile wasn't requested
        // -- unless the operator explicitly opts out (e.g. a downstream step in
        // the SAME job still needs to read this specific sensitive value from
        // disk). Otherwise, cleanupOutputFile is off: the file must survive a
        // NORMAL step so downstream steps can still read it via the
        // jsonOutputVariablesPath contract, but on a cancellation there is no
        // legitimate downstream reader left -- register it for the
        // emergency-only scrub+delete path so its cleartext values aren't left
        // on a reused self-hosted agent's temp dir until job end.
        if (tasks.getBoolInput('cleanupOutputFile', false) ||
            (hasSensitiveOutputs && tasks.getBoolInput('cleanupOutputFileIfSensitive', false))) {
            this.tempFileManager.track(jsonOutputVariablesFilePath);
        } else {
            this.tempFileManager.trackEmergencyOnly(jsonOutputVariablesFilePath);
        }

        // Auto-set pipeline variables from terraform output
        this.resultsPublisher.setOutputVariables(commandOutput.stdout);

        if (commandOutput.code !== 0) {
            throw new Error(`Terraform output failed with exit code ${commandOutput.code}.`);
        }
        return commandOutput.code;
    }

    public async plan(): Promise<number> {
        const planCommand = this.createAuthCommand("plan");
        const terraformTool = this.terraformToolHandler.createToolRunner(planCommand);
        this.applyPolicies("plan", terraformTool);

        this.argumentBuilder.applyTokens(terraformTool, await this.argumentBuilder.buildLeadingArgs({
            replaceFlag: true, refreshOnly: true, varFiles: true,
            targetResources: true, secureVarFile: true,
        }));
        const commandOptions = this.getCommandOptions();
        if (commandOptions) terraformTool.line(commandOptions);
        terraformTool.arg("-detailed-exitcode");
        this.argumentBuilder.applyTokens(terraformTool, this.argumentBuilder.parallelismTokens());
        this.argumentBuilder.appendTerraformVariables(terraformTool);

        await this.handleProvider(planCommand);
        await this.warnIfMultipleProviders();

        const publishPlanResults = tasks.getInput("publishPlanResults");
        const publishPlanSummary = tasks.getInput("publishPlanSummary");
        const tempDir = tasks.getVariable("Agent.TempDirectory") || os.tmpdir();

        // Structured path (design §7/D1): ensure a plan file exists so the
        // `terraform show -json <planfile>` run below (after this command
        // completes) has something to show. The task's OWN -out is injected
        // ONLY when publishPlanSummary is set so a publishPlanResults-only (or
        // neither) run's command line -- and therefore its attachment -- is
        // byte-for-byte unchanged (backward-compat regression, design §12.3).
        //
        // #612: if the user already saves the plan via their own `-out=<path>` in
        // commandOptions, reuse THAT path for the show -json digest instead of
        // injecting a second `-out=`. Terraform honors only the LAST `-out=` on the
        // command line, so a task-injected tempfile would silently shadow the
        // user's file -- the user's artifact plan would never be written, breaking
        // the plan-artifact-then-gated-apply pattern. Reusing the user's path also
        // makes the digest describe the exact plan that later gets applied. The
        // user's path is NOT tracked in `tempFiles`, so end-of-step cleanup never
        // deletes it. The task's own file is: only this step reads it.
        //
        // #675 2nd follow-up: detecting the user's own `-out=` must NOT be gated
        // on publishPlanSummary. commandOptions (and any -out= inside it) is
        // applied to the command line unconditionally, above -- so a bare
        // `commandOptions: -out=<path>` run with publishPlanSummary unset still
        // writes a real plan file, which embeds the active backend config (an OCI
        // PAR bearer URL included) exactly like the publishPlanSummary-injected
        // tempfile does. planFilePath must be populated in that case too, so
        // afterPlanFileWritten() below actually runs. Only the task's OWN tempfile
        // *injection* remains gated on publishPlanSummary; the digest/attachment
        // behavior below, which separately checks publishPlanSummary, is unchanged.
        const policyJson = this.wantsPolicyResults();
        if (policyJson) {
            // publishPlanResults publishes Terraform's human-readable plan text, which
            // a -json run does not produce.
            if (publishPlanResults) {
                throw new Error(tasks.loc("PolicyResultsNotSupportedWithPublishPlanResults"));
            }
            if (!commandOptionsContainsJsonFlag(commandOptions)) terraformTool.arg("-json");
        }

        let planFilePath: string | undefined = extractOutFlagPath(commandOptions);
        if (publishPlanSummary && !planFilePath) {
            planFilePath = path.join(tempDir, `terraform-plan-${uuidV4()}.tfplan`);
            this.tempFileManager.track(planFilePath);
            terraformTool.arg(`-out=${planFilePath}`);
        }

        let result: number;
        let planStdout: string | undefined;
        let planStderr: string | undefined;
        if (publishPlanResults) {
            // #492 follow-up: publishPlanResults re-echoes its capture to the
            // console below on the assumption that it is terraform's
            // human-readable plan output, which redacts sensitive values as
            // "(sensitive value)" -- but a user-supplied -json in
            // commandOptions would make that capture raw, unredacted NDJSON
            // instead. Fail closed before ever running the command rather
            // than silently reproducing the exact leak #492 fixed.
            if (commandOptionsContainsJsonFlag(commandOptions)) {
                throw new Error(tasks.loc("PlanJsonFlagNotSupportedWithPublishPlanResults"));
            }
            const commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
                cwd: planCommand.workingDirectory,
                ignoreReturnCode: true
                // The capture is silent (#492), so echo the human-readable plan
                // ourselves -- per line as it arrives (#1189), so a slow refresh
                // reports progress instead of surfacing only once plan exits.
                // Terraform's human plan format already prints `(sensitive value)`
                // for values declared sensitive, which is what makes this echo safe
                // while the `output -json` / `show -json` captures must never be
                // echoed. Route through echoSafeConsoleLine (audit id9), same as
                // apply()'s @message echo: plan output can carry provider/module/
                // remote-state -controlled text, and a line beginning `##vso[...]`/
                // `##[...]` would otherwise forge an ADO logging command (#678's fix
                // closed this for apply; the plan echo was the sibling path it never
                // covered).
            }, undefined, line => this.resultsPublisher.echoSafeConsoleLine(line));
            result = commandOutput.code;
            planStdout = commandOutput.stdout;
            planStderr = commandOutput.stderr.trim() || undefined;
        } else if (policyJson) {
            const output = await this.execJsonEchoingMessages(terraformTool, planCommand.workingDirectory);
            result = output.code;
            planStderr = output.details.join('\n') || undefined;
        } else {
            result = await this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
                cwd: planCommand.workingDirectory,
                ignoreReturnCode: true
            });
        }

        // #675 follow-up: tighten planFilePath's permissions as soon as this
        // command finishes writing it, regardless of the exit code. Runs before
        // the publishPlanResults/publishPlanSummary attachments below so neither
        // ever reads/re-shows a file some OTHER process could have gotten to first.
        if (planFilePath) {
            await this.afterPlanFileWritten(planFilePath, planCommand.workingDirectory, result !== 0 && result !== 2);
        }

        if (publishPlanResults && planStdout !== undefined) {
            // Write the attachment into the agent-managed temp directory, which the
            // agent cleans automatically at job end. The agent uploads attachment
            // files asynchronously after reading the ##vso[task.addattachment] line
            // from stdout, so we must NOT add this path to `tempFiles`: cleanupTempFiles()
            // runs in the finally of the parent handler milliseconds later and would
            // unlink the file before the agent has uploaded it, causing the upload to
            // fail with "attachment file does not exist on disk".
            // Written via the 0600/DACL secret-file primitive (#547): the raw plan
            // stdout can carry non-sensitive-but-secret attribute values, and the
            // uuid filename keeps the exclusive create collision-free.
            const attachmentPath = path.join(tempDir, `terraform-plan-${uuidV4()}.txt`);
            // An attachment is NOT agent-masked: the console echo of this same text
            // is redacted by the agent for every value registered via setSecret, but
            // the uploaded file receives no such treatment and is readable by anyone
            // with build-read. So the values that the log masks are removed here,
            // secret pipeline variables included (#1105).
            writeSecretFile(attachmentPath, scrubSecrets(planStdout, knownSecretValues()));
            // COMPAT (§ non-negotiable): the legacy terraform-plan-results attachment
            // name is passed RAW, exactly as before the structured-summary feature.
            // azure-pipelines-task-lib's addAttachment already escapes the value into
            // the ##vso[task.addattachment ...;name=NAME;] logging command (see its
            // taskcommand.escape: %/CR/LF/]/; are escaped), so publishPlanResults-only
            // runs stay byte-for-byte identical. sanitizeAttachmentName() (which
            // STRIPS those characters) is applied ONLY to the new -summary attachments,
            // whose name is echoed unescaped into the digest's own meta.name.
            tasks.addAttachment("terraform-plan-results", publishPlanResults, attachmentPath);
        }

        if (publishPlanSummary && planFilePath && (result === 0 || result === 2)) {
            await this.publishPlanSummaryAttachment(planFilePath, planCommand.workingDirectory, publishPlanSummary, tempDir);
        }

        if (result !== 0 && result !== 2) {
            // On the silent publishPlanResults path terraform's own error text
            // (stderr) no longer reaches the log via the ToolRunner echo -- fold
            // it into the failure exactly like apply() does (#613).
            this.commandExecutor.throwCommandFailure("TerraformPlanFailed", result, planStderr ? [planStderr] : []);
        }
        // A successful plan may still write warnings to stderr; with the silent
        // capture they would otherwise vanish -- pass them through at debug level
        // (mirrors apply()).
        if (planStderr) {
            tasks.debug(planStderr);
        }
        tasks.setVariable('changesPresent', (result === 2).toString(), false, true);
        return result;
    }

    /**
     * Builds and attaches the redacted PlanDigest (`terraform-plan-summary`) for
     * the structured results path (design §7, D1). Runs `terraform show -json
     * <planFilePath>` against the plan file just produced by `-out`, redacts it
     * via the WP-1 digest core, and writes/attaches it under Agent.TempDirectory.
     * Never fails the task on its own: a problem running or parsing `show -json`
     * is reported as a warning and the attachment is skipped, so the (already
     * succeeded or changes-present) plan result and the raw publishPlanResults
     * attachment, if also requested, are unaffected.
     *
     * `mode` is `"destroy"` when called from destroy() (Phase 5 §5.5 -- a destroy
     * plan is a PlanDigest whose resource_changes are all deletes) so the digest
     * carries `planMode: "destroy"` for the tab to label; omitted (plan) leaves
     * every existing plan() caller byte-unaffected.
     */
    private async publishPlanSummaryAttachment(
        planFilePath: string,
        workingDirectory: string,
        publishName: string,
        tempDir: string,
        mode?: 'destroy',
    ): Promise<void> {
        const showCommand = this.createBaseCommand("show", "-json");
        const showTool = this.terraformToolHandler.createToolRunner(showCommand);
        showTool.arg(planFilePath);

        const showOutput = await this.commandExecutor.execWithStdoutCapture(showTool, {
            cwd: workingDirectory,
            ignoreReturnCode: true,
        });
        if (showOutput.code !== 0) {
            // The capture is silent (#492), so include the captured stderr --
            // otherwise the failure's cause never reaches the log (#613).
            const stderrDetail = showOutput.stderr.trim();
            tasks.warning(`'terraform show -json' exited with code ${showOutput.code} while building the structured plan summary; skipping the 'terraform-plan-summary' attachment.${stderrDetail ? ` terraform stderr: ${stderrDetail}` : ''}`);
            return;
        }

        let planJson: unknown;
        try {
            planJson = JSON.parse(showOutput.stdout);
        } catch (error) {
            tasks.warning(`Could not parse 'terraform show -json' output for the structured plan summary; skipping the 'terraform-plan-summary' attachment: ${String(error)}`);
            return;
        }

        const digest = buildPlanDigest(planJson, this.resultsPublisher.buildDigestMeta(publishName, workingDirectory), mode ? { mode } : undefined);
        this.resultsPublisher.writeAndAttachDigest('plan', digest, tempDir);
    }

    /**
     * Builds and attaches the redacted StateDigest (`terraform-state-summary`)
     * for the structured state-inventory path (Phase 5 §5.5). Runs a SEPARATE
     * `terraform show -json` (no plan-file argument, so Terraform shows the
     * CURRENT state) independent of the main `show()` command that triggered it,
     * mirroring publishPlanSummaryAttachment's independent `show -json
     * <planFilePath>` call. Never fails the task on its own: a problem running or
     * parsing `show -json`, or building/serializing/attaching the digest, is
     * reported as a warning and the attachment is skipped, exactly like the
     * plan-summary path.
     */
    private async publishStateSummaryAttachment(
        workingDirectory: string,
        publishName: string,
        tempDir: string,
    ): Promise<void> {
        const showCommand = this.createBaseCommand("show", "-json");
        const showTool = this.terraformToolHandler.createToolRunner(showCommand);

        const showOutput = await this.commandExecutor.execWithStdoutCapture(showTool, {
            cwd: workingDirectory,
            ignoreReturnCode: true,
        });
        if (showOutput.code !== 0) {
            // The capture is silent (#492), so include the captured stderr --
            // otherwise the failure's cause never reaches the log (#613).
            const stderrDetail = showOutput.stderr.trim();
            tasks.warning(`'terraform show -json' exited with code ${showOutput.code} while building the structured state summary; skipping the 'terraform-state-summary' attachment.${stderrDetail ? ` terraform stderr: ${stderrDetail}` : ''}`);
            return;
        }

        let stateJson: unknown;
        try {
            stateJson = JSON.parse(showOutput.stdout);
        } catch (error) {
            tasks.warning(`Could not parse 'terraform show -json' output for the structured state summary; skipping the 'terraform-state-summary' attachment: ${String(error)}`);
            return;
        }

        // Build + attach is guarded (warn-and-skip) exactly like the show/parse
        // steps above: the structured state summary must NEVER fail the task on
        // its own. buildStateDigest is pure but fails closed by throwing on an
        // unexpected shape, and its size-cap step (capDigestBytes) is the last
        // line of defense against a multi-megabyte state -- so an unexpected
        // throw here degrades to a skipped attachment, not a failed `terraform
        // show` (the caller in show() awaits this with no try/catch of its own).
        try {
            const digest = buildStateDigest(stateJson, this.resultsPublisher.buildDigestMeta(publishName, workingDirectory));
            this.resultsPublisher.writeAndAttachDigest('state', digest, tempDir);
        } catch (error) {
            tasks.warning(`Could not build the structured state summary; skipping the 'terraform-state-summary' attachment: ${String(error)}`);
        }
    }



    public async custom(): Promise<number> {
        const outputTo = tasks.getInput("outputTo");
        const commandOptions = this.getCommandOptions();
        const customCommand = this.createAuthCommand(
            // A free-form argument string: read through the package's silent reader so
            // a URL with userinfo or a credential-named -var assignment in it is
            // registered before task-lib's own debug line could print it (#1105).
            readUrlInput("customCommand", true),
            commandOptions
        );

        const terraformTool = this.terraformToolHandler.createToolRunner(customCommand);
        // `customCommand: plan` with `-policies` reaches Terraform through this
        // passthrough exactly as the plan command does, fail-open behaviour included.
        this.applyPolicies("custom", terraformTool, `${customCommand.name} ${commandOptions ?? ''}`);
        await this.handleProvider(customCommand);

        // #675 sibling: `customCommand: plan` (or `plan -destroy`) plus a
        // user-supplied `-out=` in commandOptions writes a real saved-plan file
        // through this same free-text passthrough -- Terraform doesn't care that
        // the task labels the step "custom" rather than "plan". Detected
        // unconditionally, exactly like plan()'s own unconditional
        // extractOutFlagPath() call (#675 2nd follow-up). Wrapped in
        // try/catch/finally mirroring init()'s identical afterInit() pattern: a failing custom command still
        // leaves this block by throwing (the console path REJECTS, the file path
        // re-raises its own captured code after persisting its output) -- the hook
        // must still run on that path, and the original error is re-thrown
        // unchanged afterward.
        const planFilePath = extractOutFlagPath(commandOptions);
        let result: number | undefined;
        let customError: unknown;
        try {
            if (outputTo === "console") {
                result = await this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
                    cwd: customCommand.workingDirectory
                });
            } else if (outputTo === "file") {
                const customFilePath = path.resolve(customCommand.workingDirectory, tasks.getInput("filename") || '');
                // #202/#203 class: the try/finally above only guarantees the
                // afterPlanFileWritten hook on a rejecting exec -- the write and
                // the customFilePath export sit AFTER the await inside the try, so
                // a non-zero exit skipped both and silently discarded the captured
                // output. Persist first, then re-raise the failure below.
                const commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
                    cwd: customCommand.workingDirectory,
                    ignoreReturnCode: true,
                });

                this.resultsPublisher.writeCommandOutputFile(customFilePath, commandOutput.stdout);
                const safeCustomFilePath = this.resultsPublisher.sanitizeOutputVariableValue(customFilePath);
                if (safeCustomFilePath) {
                    tasks.setVariable('customFilePath', safeCustomFilePath, false, true);
                } else {
                    tasks.warning(`customFilePath '${customFilePath}' failed output-variable validation (length/printable-ASCII); skipping the customFilePath output variable.`);
                }
                // #868: customCommand is free-form, so its output shape is unknown --
                // only attempt sensitive-value detection when the operator's own
                // commandOptions requested -json (mirrors show()'s outputFormat==="json"
                // gate; custom has no outputFormat input of its own). The file is
                // always registered for cleanup: at normal completion when it holds
                // sensitive values (unless opted out), otherwise only on a cancellation.
                // A document that could not be checked is kept, with a warning: plenty
                // of `-json` commands print something that is not a plan or a state.
                const hasSensitive = commandOptionsContainsJsonFlag(commandOptions) &&
                    this.resultsPublisher.warnIfSensitiveOutputs(commandOutput.stdout, customFilePath, false) === 'sensitive';
                if (hasSensitive && tasks.getBoolInput('cleanupShowFileIfSensitive', false)) {
                    this.tempFileManager.track(customFilePath);
                } else {
                    this.tempFileManager.trackEmergencyOnly(customFilePath);
                }
                result = commandOutput.code;
                if (result !== 0) {
                    throw new Error(`Terraform custom command failed with exit code ${result}.`);
                }
            } else {
                throw new Error("Invalid outputTo value. Must be 'console' or 'file'.");
            }
        } catch (error) {
            customError = error;
        } finally {
            if (planFilePath) {
                await this.afterPlanFileWritten(planFilePath, customCommand.workingDirectory, customError !== undefined);
            }
        }

        if (customError !== undefined) {
            throw customError;
        }

        return result!;
    }

    public async apply(): Promise<number> {
        const applyCommand = this.createAuthCommand("apply");
        const terraformTool = this.terraformToolHandler.createToolRunner(applyCommand);
        this.applyPolicies("apply", terraformTool);

        this.argumentBuilder.applyTokens(terraformTool, await this.argumentBuilder.buildLeadingArgs({
            replaceFlag: true, refreshOnly: true, varFiles: true,
            targetResources: true, secureVarFile: true,
        }));

        // Read publishApplyResults BEFORE applyAutoApprove so the structured
        // path's `-json` can be emitted between `-auto-approve` and the (possibly
        // positional plan-file) `commandOptions` -- see #613 and applyAutoApprove's
        // `extraFlags` doc. Appending `-json` after commandOptions (as before)
        // produced `apply -auto-approve <planfile> -json`, which Terraform rejects
        // as "Too many command line arguments" for the standard saved-plan pattern.
        const publishApplyResults = tasks.getInput("publishApplyResults");
        // Structured path (design §7/D2): -json replaces terraform's
        // human-readable apply log, so the raw NDJSON must not hit the console
        // (silent) -- each event's already-human-readable @message is echoed
        // per line AS IT ARRIVES below instead (#1189), preserving the live-log
        // experience while the structured (secret-bearing) fields are consumed
        // only by the redaction pipeline, never printed.
        const policyJson = this.wantsPolicyResults();
        const addJson = publishApplyResults || (policyJson && !commandOptionsContainsJsonFlag(this.getCommandOptions()));
        this.applyAutoApprove(terraformTool, addJson ? ["-json"] : []);
        this.argumentBuilder.applyTokens(terraformTool, this.argumentBuilder.parallelismTokens());
        this.argumentBuilder.appendTerraformVariables(terraformTool);

        await this.handleProvider(applyCommand);
        await this.warnIfMultipleProviders();

        if (!publishApplyResults) {
            if (policyJson) {
                const output = await this.execJsonEchoingMessages(terraformTool, applyCommand.workingDirectory);
                if (output.code !== 0) {
                    this.commandExecutor.throwCommandFailure("TerraformApplyFailed", output.code, output.details);
                }
                return output.code;
            }
            return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
                cwd: applyCommand.workingDirectory
            });
        }

        let commandOutput: { code: number; stdout: string; stderr: string };
        try {
            commandOutput = await this.commandExecutor.execWithStdoutCapture(terraformTool, {
                cwd: applyCommand.workingDirectory,
                silent: true,
                ignoreReturnCode: true,
            }, undefined, line => this.resultsPublisher.echoApplyMessageLine(line));
            await this.resultsPublisher.publishApplySummaryAttachment(commandOutput.stdout, applyCommand.workingDirectory, publishApplyResults);
        } catch (error) {
            if (!(error instanceof OutputTooLargeError)) throw error;
            // The apply has ended, and its own exit code decides, not its summary.
            tasks.warning(`No summary of this apply is published: ${error.message}`);
            commandOutput = { code: error.code, stdout: '', stderr: error.stderr };
        }

        // Preserve exit-code semantics exactly: apply still fails the task on a
        // non-zero exit, same as the non-structured path's native execAsync
        // rejection above (ignoreReturnCode was needed here only so a FAILED
        // apply's NDJSON is still available to build the digest's
        // appliedBeforeFailure/diagnostics picture).
        const stderr = commandOutput.stderr.trim();
        if (commandOutput.code !== 0) {
            // #613: with silent:true the ToolRunner does NOT echo Terraform's own
            // output, and CLI usage errors / provider crashes go to STDERR -- not
            // the -json NDJSON stdout stream the digest consumes. Fold the captured
            // stderr into the failure so the cause is never swallowed (the incident
            // showed only a bare "exit code 1" with an empty log).
            //
            // #750: under -json, a real terraform CLI-level failure (e.g. an
            // unreadable saved plan file) is instead reported as a `diagnostic`
            // event on STDOUT, not stderr -- the stderr-fold above alone never
            // sees it, reproducing the exact "bare exit code, no cause" problem
            // #613 fixed, just via the one path that fix didn't cover. Fold any
            // error-severity diagnostic summaries from the NDJSON alongside
            // stderr.
            const errorDiagnostics = this.resultsPublisher.extractApplyErrorDiagnostics(commandOutput.stdout);
            this.commandExecutor.throwCommandFailure("TerraformApplyFailed", commandOutput.code, [...errorDiagnostics, ...(stderr ? [stderr] : [])]);
        }
        // A successful apply may still write warnings to stderr; pass them through
        // at debug level (they are not part of the NDJSON the digest is built from).
        if (stderr) {
            tasks.debug(stderr);
        }
        return commandOutput.code;
    }





    public async destroy(): Promise<number> {
        const destroyCommand = this.createAuthCommand("destroy");
        const terraformTool = this.terraformToolHandler.createToolRunner(destroyCommand);
        this.applyPolicies("destroy", terraformTool);

        this.argumentBuilder.applyTokens(terraformTool, await this.argumentBuilder.buildLeadingArgs({
            varFiles: true, targetResources: true, secureVarFile: true,
        }));
        const policyJson = this.wantsPolicyResults();
        this.applyAutoApprove(terraformTool, policyJson && !commandOptionsContainsJsonFlag(this.getCommandOptions()) ? ["-json"] : []);
        this.argumentBuilder.applyTokens(terraformTool, this.argumentBuilder.parallelismTokens());
        this.argumentBuilder.appendTerraformVariables(terraformTool);

        await this.handleProvider(destroyCommand);
        await this.warnIfMultipleProviders();

        const publishPlanSummary = tasks.getInput("publishPlanSummary");
        const tempDir = tasks.getVariable("Agent.TempDirectory") || os.tmpdir();

        // Structured path (Phase 5 §5.5): a destroy plan IS a PlanDigest whose
        // resource_changes are all deletes, so this reuses buildPlanDigest /
        // publishPlanSummaryAttachment exactly as plan() does above, passing
        // mode:"destroy" so the tab can label the view. -out is added ONLY when
        // publishPlanSummary is set (same gating as plan()'s -out), so a run with
        // neither publish input set has a byte-for-byte unchanged command line
        // (backward-compat, design §12.3 applied to destroy).
        //
        // #749: unlike plan(), destroy() cannot inject its OWN `-out=` on the
        // real destroy command -- real `terraform destroy` is a convenience
        // alias for `terraform apply -destroy`, and apply does not accept
        // `-out=` at all (a plan-only concept: -out SAVES a new plan file;
        // apply/destroy CONSUME one or run interactively, neither ever produces
        // one). A prior fix injected `-out=` here anyway, which real terraform
        // rejected outright ("flag provided but not defined: -out") every time
        // destroy + publishPlanSummary were used together.
        //
        // #612 (sibling): honor a user-supplied `-out=` in commandOptions
        // identically to plan() -- reuse it for the show -json digest and run
        // no separate plan of our own. (Real terraform destroy would itself
        // reject a user's own `-out=` the same way, so this only matters if an
        // operator is relying on destroy silently ignoring an `-out=` they
        // also pass to other commands via a shared commandOptions value.)
        let planFilePath: string | undefined;
        if (publishPlanSummary) {
            const userOutPath = extractOutFlagPath(this.getCommandOptions());
            if (userOutPath) {
                planFilePath = userOutPath;
            } else {
                // Run a SEPARATE, real `terraform plan -destroy -out=<file>` to
                // produce a genuine destroy-plan file for the digest -- the same
                // shape of extra, independent terraform invocation
                // publishStateSummaryAttachment() already runs for show(). Runs
                // BEFORE the real destroy below, using the same leading args
                // (var files/target resources/secure var file) so the preview
                // matches what destroy is about to do.
                planFilePath = path.join(tempDir, `terraform-destroy-${uuidV4()}.tfplan`);
                this.tempFileManager.track(planFilePath);
                await this.runDestroyPlanForSummary(planFilePath, destroyCommand.workingDirectory);
            }
        }

        if (!publishPlanSummary) {
            if (policyJson) {
                const output = await this.execJsonEchoingMessages(terraformTool, destroyCommand.workingDirectory);
                if (output.code !== 0) {
                    this.commandExecutor.throwCommandFailure("TerraformDestroyFailed", output.code, output.details);
                }
                return output.code;
            }
            return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
                cwd: destroyCommand.workingDirectory
            });
        }

        // ignoreReturnCode: a FAILED destroy should still get its
        // pre-destroy plan digest attached below (useful context for the
        // failure) -- mirrors apply()'s identical ignoreReturnCode/manual-throw
        // pattern for the same reason (design D2). Destroy still auto-approves
        // and still fails the task on a non-zero exit exactly as the
        // non-structured path above.
        let result: number;
        let failureDetails: string[] = [];
        if (policyJson) {
            const output = await this.execJsonEchoingMessages(terraformTool, destroyCommand.workingDirectory);
            result = output.code;
            failureDetails = output.details;
        } else {
            result = await this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
                cwd: destroyCommand.workingDirectory,
                ignoreReturnCode: true,
            });
        }

        // #675 follow-up: same reasoning as plan()'s call above. Also covers
        // the user-supplied `-out=` case (#612, above) that
        // runDestroyPlanForSummary() never touches -- redundant-but-harmless
        // (idempotent) for the task-tempfile case, which runDestroyPlanForSummary()
        // already tightened itself immediately after producing it.
        await this.afterPlanFileWritten(planFilePath!, destroyCommand.workingDirectory, result !== 0);

        await this.publishPlanSummaryAttachment(planFilePath!, destroyCommand.workingDirectory, publishPlanSummary, tempDir, 'destroy');

        if (result !== 0) {
            this.commandExecutor.throwCommandFailure("TerraformDestroyFailed", result, failureDetails);
        }
        return result;
    }

    /**
     * Runs a SEPARATE, real `terraform plan -destroy -out=<planFilePath>` to
     * produce a genuine destroy-plan file for destroy()'s publishPlanSummary
     * digest (#749). Real `terraform destroy` (a convenience alias for `apply
     * -destroy`) does not accept `-out=` at all, unlike plan()'s single-command
     * `-out=` injection -- destroy's structured summary needs this independent
     * plan invocation before the real (auto-approved, `-out`-free) destroy runs.
     * Uses the same leading args (var files/target resources/secure var file)
     * destroy() itself applies, so the preview matches what destroy is about to
     * do; deliberately does NOT forward destroy's own commandOptions (which may
     * carry destroy-specific flags plan doesn't accept) beyond that.
     *
     * Fails loudly (throws) rather than silently degrading like
     * publishPlanSummaryAttachment's own `show -json` failures do: a failure
     * here means the working directory itself can't produce a valid plan (bad
     * HCL, backend issue), and proceeding to a real destroy blind would be
     * unsafe.
     */
    private async runDestroyPlanForSummary(planFilePath: string, workingDirectory: string): Promise<void> {
        const planCommand = this.createBaseCommand("plan");
        const planTool = this.terraformToolHandler.createToolRunner(planCommand);
        // -destroy/-out are discrete argv tokens, not spliced into additionalArgs
        // (which reaches toolRunner.line() and word-splits on whitespace) -- a
        // tempDir containing a space (#1031 reopen) would otherwise fragment
        // -out=<path> into two argv entries. Matches plan()'s own -out= injection
        // above (`terraformTool.arg(\`-out=${planFilePath}\`)`).
        planTool.arg("-destroy");
        planTool.arg(`-out=${planFilePath}`);
        this.argumentBuilder.applyTokens(planTool, await this.argumentBuilder.buildLeadingArgs({
            varFiles: true, targetResources: true, secureVarFile: true,
        }));
        this.argumentBuilder.appendTerraformVariables(planTool);

        const result = await this.commandExecutor.execWithTimeout(planTool, <IExecOptions>{
            cwd: workingDirectory,
            ignoreReturnCode: true,
        });
        // #675 follow-up: tighten planFilePath's permissions immediately after
        // THIS sub-plan produces it -- before the throw below, so a failing sub-plan (result !== 0 && !== 2)
        // still gets the file it may have already written hardened rather than
        // skipped, mirroring init()'s own try/finally reasoning.
        await this.afterPlanFileWritten(planFilePath, workingDirectory, result !== 0 && result !== 2);
        if (result !== 0 && result !== 2) {
            throw new Error(tasks.loc("TerraformDestroyPlanForSummaryFailed", result));
        }
    }

    /**
     * Forces `-auto-approve` on the tool runner (apply/destroy), then applies any
     * free-form `commandOptions`. If the user already supplied `-auto-approve` in
     * `commandOptions`, it is not added a second time.
     *
     * `extraFlags` are emitted AFTER `-auto-approve` but BEFORE `commandOptions`.
     * This ordering matters for #613: for the standard saved-plan apply pattern
     * `commandOptions` is a POSITIONAL plan-file path, and Terraform's flag parser
     * stops at the first positional argument -- so a flag (e.g. `-json`) appended
     * after `commandOptions` is rejected as a second positional ("Too many command
     * line arguments"). Placing such flags here guarantees they precede the
     * positional. Defaults to none, so destroy()'s call is byte-for-byte unchanged.
     */
    private applyAutoApprove(terraformTool: ToolRunner, extraFlags: string[] = []): void {
        const commandOptions = this.getCommandOptions();
        if (!commandOptions || !commandOptions.includes('-auto-approve')) {
            terraformTool.arg('-auto-approve');
        }
        for (const flag of extraFlags) {
            terraformTool.arg(flag);
        }
        if (commandOptions) terraformTool.line(commandOptions);
    }

    public async validate(): Promise<number> {
        const validateCommand = this.createBaseCommand(
            "validate",
            this.getCommandOptions()
        );

        const terraformTool = this.terraformToolHandler.createToolRunner(validateCommand);

        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: validateCommand.workingDirectory
        });
    }

    public async workspace(): Promise<number> {
        const subCommand = tasks.getInput("workspaceSubCommand", true)!;
        const workspaceName = tasks.getInput("workspaceName", false);
        if (workspaceName) assertNotAnOption('workspaceName', workspaceName);
        const commandOptions = this.getCommandOptions();

        // workspaceName is a single structured value (a workspace name), not
        // author-controlled multi-flag text like commandOptions -- it must not go
        // through additionalArgs/toolRunner.line(), which word-splits on
        // whitespace (#1031). Applied as its own argv token via .arg() instead, in
        // the same order the old spliced string would have produced (name, then
        // commandOptions).
        const workspaceCommand = this.createBaseCommand(`workspace ${subCommand}`);

        const terraformTool = this.terraformToolHandler.createToolRunner(workspaceCommand);
        if (workspaceName) { terraformTool.arg(workspaceName); }
        if (commandOptions) { terraformTool.line(commandOptions); }
        // #675 option 3: workspace reaches neither handleBackend nor
        // handleProvider, so this is its only route to the provider handler's
        // per-step backend-credential housekeeping. Before the tool runs, so a
        // failing workspace command is still covered.
        await this.onStateTouchingCommand(workspaceCommand.workingDirectory);
        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: workspaceCommand.workingDirectory
        });
    }

    public async state(): Promise<number> {
        const subCommand = tasks.getInput("stateSubCommand", true)!;
        const stateAddress = tasks.getInput("stateAddress", false);
        if (stateAddress) assertNotAnOption('stateAddress', stateAddress);
        const commandOptions = this.getCommandOptions();

        if (subCommand === 'push') {
            tasks.warning("terraform state push is a potentially destructive operation. Ensure you have a current backup of your state file.");
        }

        // stateAddress is a single structured value (a resource address), kept out
        // of additionalArgs/toolRunner.line() for the same word-splitting reason as
        // workspaceName above (#1031); order preserved (commandOptions, then
        // stateAddress).
        const stateCommand = this.createBaseCommand(`state ${subCommand}`);

        const terraformTool = this.terraformToolHandler.createToolRunner(stateCommand);
        if (commandOptions) { terraformTool.line(commandOptions); }
        if (stateAddress) { terraformTool.arg(stateAddress); }
        // #675 option 3 — see workspace() above for the reasoning.
        await this.onStateTouchingCommand(stateCommand.workingDirectory);
        if (subCommand === 'pull') {
            if (!tasks.getBoolInput('statePullToConsole', false)) return this.pullStateToFile(terraformTool, stateCommand.workingDirectory);
            tasks.warning(tasks.loc('StatePulledToConsole'));
        }
        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: stateCommand.workingDirectory
        });
    }

    /** A state holds every sensitive value in clear text, so it does not belong in the log (#1376). */
    private async pullStateToFile(terraformTool: ToolRunner, workingDirectory: string): Promise<number> {
        const output = await this.commandExecutor.execWithStdoutCapture(terraformTool, { cwd: workingDirectory, ignoreReturnCode: true });
        const stderr = output.stderr.trim();
        if (output.code !== 0) this.commandExecutor.throwCommandFailure('TerraformStatePullFailed', output.code, stderr ? [stderr] : []);
        if (stderr) tasks.debug(stderr);

        const stateFilePath = path.join(tasks.getVariable('Agent.TempDirectory') || os.tmpdir(), `terraform-state-${uuidV4()}.json`);
        this.resultsPublisher.writeCommandOutputFile(stateFilePath, output.stdout);
        const safeStateFilePath = this.resultsPublisher.sanitizeOutputVariableValue(stateFilePath);
        if (safeStateFilePath) {
            tasks.setVariable('stateFilePath', safeStateFilePath, false, true);
        } else {
            tasks.warning(`stateFilePath '${stateFilePath}' failed output-variable validation (length/printable-ASCII); skipping the stateFilePath output variable.`);
        }
        this.resultsPublisher.warnIfSensitiveOutputs(output.stdout, stateFilePath, false);
        // Later steps read it, until the agent empties its temp directory at the end of the job.
        this.tempFileManager.trackEmergencyOnly(stateFilePath);
        console.log(tasks.loc('StatePulledToFile'));
        return output.code;
    }

    public async fmt(): Promise<number> {
        const fmtCheck = tasks.getBoolInput("fmtCheck", false);
        let args = "";
        if (fmtCheck) { args += " -check"; }
        if (tasks.getBoolInput("fmtRecursive", false)) { args += " -recursive"; }
        if (tasks.getBoolInput("fmtDiff", false)) { args += " -diff"; }
        const commandOptions = this.getCommandOptions();
        if (commandOptions) { args += ` ${commandOptions}`; }

        const fmtCommand = this.createBaseCommand(
            "fmt",
            args.trim() || undefined
        );

        const terraformTool = this.terraformToolHandler.createToolRunner(fmtCommand);

        // #826: stdout and stderr are captured into SEPARATE buffers (not one
        // shared buffer) via ADDITIVE listeners -- not execWithStdoutCapture,
        // which forces `silent: true` and would suppress the live console echo
        // this command has always had -- so a non-zero exit can be
        // differentiated instead of the bare ToolRunner default, mirroring
        // TerraformDocsV1's --output-check handling. `-check` reports
        // unformatted files as a plain filename-per-line list on STDOUT with no
        // error diagnostic (confirmed by this task's own FmtFail fixture); a
        // genuine crash (bad HCL, permissions, ...) writes its diagnostic to
        // STDERR instead and produces no stdout -- so "not formatted" is keyed
        // off stdout specifically, not merely "was ANYTHING captured" (which
        // previously misclassified a stderr-only crash as unformatted files).
        // Any other non-zero exit falls back to a generic message with BOTH
        // captured streams folded in, same as plan()/apply()'s existing
        // stderr-fold precedent (#613).
        const capture = this.commandExecutor.captureMessageStreams(terraformTool);

        const code = await this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: fmtCommand.workingDirectory,
            ignoreReturnCode: true,
        });

        if (code !== 0) {
            if (fmtCheck) {
                const files = splitNonEmptyLines(capture.stdout());
                if (files.length > 0) {
                    throw new Error(tasks.loc("TerraformFmtNotFormatted", files.length));
                }
            }
            this.commandExecutor.throwCommandFailure("TerraformFmtFailed", code, [capture.stdout().trim(), capture.stderr().trim()]);
        }
        return code;
    }

    public async test(): Promise<number> {
        const commandOptions = this.getCommandOptions();
        const junitPath = tasks.getInput("testJunitXmlPath", false);
        const testFilter = tasks.getInput("testFilter", false);

        // junitPath/testFilter are single structured values (a filesystem path, a
        // filter pattern) baked into a whole "-flag=value" argv token each -- kept
        // out of additionalArgs/toolRunner.line() so a value containing a space
        // (e.g. a Windows junit path under "Program Files") can't be word-split
        // into two argv entries and corrupt the flag (#1031). Order preserved
        // (commandOptions text, then -junit-xml, then -filter).
        const applyTestArgs = (terraformTool: ToolRunner): void => {
            if (commandOptions) { terraformTool.line(commandOptions); }
            if (junitPath) { terraformTool.arg(`-junit-xml=${junitPath}`); }
            if (testFilter) { terraformTool.arg(`-filter=${testFilter}`); }
        };

        // Service connection is optional for test. Unit/validation tests don't need
        // provider auth, but integration tests (run blocks with command = apply) may.
        const serviceName = tasks.getInput(this.getServiceName(), false);
        if (serviceName) {
            const testCommand = this.createAuthCommand("test");
            const terraformTool = this.terraformToolHandler.createToolRunner(testCommand);
            applyTestArgs(terraformTool);
            await this.handleProvider(testCommand);
            return this.runTestCommand(terraformTool, testCommand.workingDirectory);
        }

        const testCommand = this.createBaseCommand("test");
        const terraformTool = this.terraformToolHandler.createToolRunner(testCommand);
        applyTestArgs(terraformTool);
        return this.runTestCommand(terraformTool, testCommand.workingDirectory);
    }

    /**
     * Runs `terraform test` with bounded stdout/stderr capture (ADDITIVE
     * listeners -- not execWithStdoutCapture, so the live console echo this
     * command has always had is preserved) so a non-zero exit's failure
     * message carries the actual terraform detail instead of the bare
     * ToolRunner default (#826) -- mirrors plan()/apply()'s existing
     * stderr-fold precedent (#613). Unlike fmt()'s `-check` case, `terraform
     * test` has no single well-known machine-checkable marker distinguishing
     * "tests ran and some failed" from "the test command itself crashed" in
     * its human-readable output, so this does not attempt to synthesize a
     * pass/fail count -- it surfaces the captured detail either way, which is
     * the actionable improvement the issue asks for without guessing at an
     * unverified output format. Streams are captured separately (mirroring
     * fmt()'s #826 fix) purely so a verbose stdout test report can't crowd a
     * genuinely useful stderr diagnostic out of the shared byte budget --
     * both are still folded into the one TerraformTestFailed message either
     * way; there is no classification/message-choice difference like fmt()'s.
     */
    private async runTestCommand(terraformTool: ToolRunner, workingDirectory: string): Promise<number> {
        const capture = this.commandExecutor.captureMessageStreams(terraformTool);

        const code = await this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: workingDirectory,
            ignoreReturnCode: true,
        });

        if (code !== 0) {
            this.commandExecutor.throwCommandFailure("TerraformTestFailed", code, [capture.stdout().trim(), capture.stderr().trim()]);
        }
        return code;
    }

    public async get(): Promise<number> {
        const getCommand = this.createBaseCommand(
            "get",
            this.getCommandOptions()
        );

        const terraformTool = this.terraformToolHandler.createToolRunner(getCommand);
        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: getCommand.workingDirectory
        });
    }

    public async import(): Promise<number> {
        // Terraform reads no options after the address, so the ID needs no check.
        const resourceAddress = tasks.getInput("importAddress", true)!;
        assertNotAnOption('importAddress', resourceAddress);
        const resourceId = tasks.getInput("importId", true)!;

        const importCommand = this.createAuthCommand("import");
        const terraformTool = this.terraformToolHandler.createToolRunner(importCommand);

        this.argumentBuilder.applyTokens(terraformTool, await this.argumentBuilder.buildLeadingArgs({
            varFiles: true, secureVarFile: true,
        }));
        const commandOptions = this.getCommandOptions();
        if (commandOptions) terraformTool.line(commandOptions);
        // Address and id are passed as discrete argv entries so an id containing
        // spaces is not split.
        terraformTool.arg(resourceAddress);
        terraformTool.arg(resourceId);
        this.argumentBuilder.appendTerraformVariables(terraformTool);

        await this.handleProvider(importCommand);

        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: importCommand.workingDirectory
        });
    }

    public async forceUnlock(): Promise<number> {
        const lockId = tasks.getInput("lockId", true)!;
        assertNotAnOption('lockId', lockId);
        const commandOptions = this.getCommandOptions();

        tasks.warning("terraform force-unlock removes the lock on the state for the current configuration. This will allow other users or automation to acquire the lock and potentially modify the state.");

        // lockId is a single structured value (a lock ID), kept out of
        // additionalArgs/toolRunner.line() for the same word-splitting reason as
        // workspaceName/stateAddress above (#1031). Order preserved (-force,
        // commandOptions, lockId).
        const unlockCommand = this.createBaseCommand("force-unlock");
        const terraformTool = this.terraformToolHandler.createToolRunner(unlockCommand);
        terraformTool.arg("-force");
        if (commandOptions) { terraformTool.line(commandOptions); }
        terraformTool.arg(lockId);
        // #675 option 3 — see workspace() above for the reasoning.
        await this.onStateTouchingCommand(unlockCommand.workingDirectory);
        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: unlockCommand.workingDirectory
        });
    }

    public async refresh(): Promise<number> {
        const refreshCommand = this.createAuthCommand("refresh");
        const terraformTool = this.terraformToolHandler.createToolRunner(refreshCommand);

        this.argumentBuilder.applyTokens(terraformTool, await this.argumentBuilder.buildLeadingArgs({
            varFiles: true, targetResources: true, secureVarFile: true,
        }));
        const commandOptions = this.getCommandOptions();
        if (commandOptions) terraformTool.line(commandOptions);
        this.argumentBuilder.applyTokens(terraformTool, this.argumentBuilder.parallelismTokens());
        this.argumentBuilder.appendTerraformVariables(terraformTool);

        await this.handleProvider(refreshCommand);

        return this.commandExecutor.execWithTimeout(terraformTool, <IExecOptions>{
            cwd: refreshCommand.workingDirectory
        });
    }

    // --- Pipeline variable helpers ---





}
