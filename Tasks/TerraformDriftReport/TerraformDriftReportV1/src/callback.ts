import type * as TaskLib from 'azure-pipelines-task-lib/task';
import { createHttpsClient, HttpResponse, DEFAULT_REQUEST_TIMEOUT_MS } from './https-client';
import { retryAsync, assertTlsOptOutDestinationIsPrivate, TlsOptOutDestinationError } from '@4cloudguru/pipeline-task-core';

// The HTTPS transport (createHttpsClient, truncateBody, types) is shared
// byte-for-byte with TerraformModulePublish via ./https-client and guarded by
// scripts/check-shared-modules.js.
export { truncateBody } from './https-client';

/**
 * Resolves the callback TLS-verification flag, fail-secure. The task input is a
 * boolean with a task.json defaultValue of "true", but that default only applies
 * in the classic editor — tasks.getBoolInput returns false for an absent or blank
 * runtime value (e.g. a YAML pipeline that omits rejectUnauthorized), which would
 * silently turn TLS verification OFF. Read the raw value and default a missing or
 * blank input to verify; only an explicit "false" (case-insensitive) disables it.
 */
export function resolveRejectUnauthorized(raw: string | undefined): boolean {
    return (raw || 'true').trim().toUpperCase() !== 'FALSE';
}

/**
 * rejectUnauthorized=false only makes sense for an internal callback endpoint
 * fronted by a private CA the agent doesn't trust, so the destination must be
 * PROVABLY private before the switch is honoured -- the #588 class, shared
 * with TerraformModulePublishV1's registryUrl.
 *
 * The decision lives in @4cloudguru/pipeline-task-core
 * (assertTlsOptOutDestinationIsPrivate) rather than here: this task and
 * ModulePublish had two hand-written spellings of the same control, and the
 * weaker of the two was bypassed by a rooted FQDN because neither normalised
 * the hostname. The shared guard lowercases and strips ONE trailing dot before
 * every comparison, refuses userinfo, and fails closed on a URL that does not
 * parse; only the loc mapping below is task-side, so the message stays
 * localised per input.
 *
 * azure-pipelines-task-lib is require()'d lazily here (instead of a top-level
 * import), matching https-client.ts's buildProxyAgent for the same reason: an
 * eager top-level require would run before a mock-run test harness's
 * tr.setInput() calls when a test imports this module's exports (e.g.
 * resolveRejectUnauthorized) directly for a pure helper, permanently
 * poisoning task-lib's process-global input/endpoint snapshot for the rest of
 * the test process.
 */
export async function assertRejectUnauthorizedNotAgainstPublicHost(callbackUrl: string): Promise<void> {
    const tasks = require('azure-pipelines-task-lib/task') as typeof TaskLib;
    try {
        await assertTlsOptOutDestinationIsPrivate('callbackUrl', callbackUrl);
    } catch (error) {
        if (error instanceof TlsOptOutDestinationError) {
            // safeDestination, never the raw input: it can carry userinfo (#1105 class sweep).
            throw new Error(
                error.reason === 'not-private'
                    ? tasks.loc('RejectUnauthorizedPublicHostRejected', error.safeDestination)
                    : tasks.loc('RejectUnauthorizedUrlUnparseable', error.safeDestination),
            );
        }
        throw error;
    }
}

/**
 * Resolves the callback-failure gating flag, fail-secure (same pattern as
 * resolveRejectUnauthorized above, for the same reason: tasks.getBoolInput
 * returns false for an absent or blank runtime value, which would silently
 * flip this from its non-breaking "true" default). The task defaults to
 * failing the task on a non-2xx callback response, preserving the task's
 * original behavior; only an explicit "false" makes a failed callback a
 * non-fatal warning.
 */
export function resolveFailOnCallbackError(raw: string | undefined): boolean {
    return (raw || 'true').trim().toUpperCase() !== 'FALSE';
}

/**
 * Minimal HTTPS POST backed by the shared https client. rejectUnauthorized
 * = false disables TLS verification — only for an internal TSM callback fronted
 * by a private CA the agent does not trust.
 */
export function postJson(
    url: string,
    headers: Record<string, string>,
    body: string,
    rejectUnauthorized = true,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<HttpResponse> {
    return createHttpsClient(rejectUnauthorized, timeoutMs)(
        'POST',
        url,
        { ...headers, 'Content-Type': 'application/json' },
        body,
    );
}

/**
 * Whether the request failed before anything of it was sent: the name was not found, or no
 * connection could be made. Node names the failed system call, and joins the errors of all
 * addresses that it tried in one error.
 */
function failedBeforeSending(error: unknown): boolean {
    const { errors, syscall } = error as NodeJS.ErrnoException & { errors?: unknown[] };
    return errors ? errors.every(failedBeforeSending) : syscall === 'connect' || syscall === 'getaddrinfo';
}

/**
 * Retries postJson a bounded number of times, but only while nothing was sent. The
 * callback token is one-shot: once the request is on its way, the server can have used the
 * token up, whether its answer is a 5xx or gets lost, and a retry would be refused as a
 * replay and report a failure for a result that was recorded (#1395).
 */
export async function postJsonWithRetry(
    url: string,
    headers: Record<string, string>,
    body: string,
    rejectUnauthorized = true,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    opts: { retries?: number; baseDelayMs?: number; log?: (message: string) => void } = {},
): Promise<HttpResponse> {
    const retries = opts.retries ?? 3;
    const baseDelayMs = opts.baseDelayMs ?? 500;
    return retryAsync(() => postJson(url, headers, body, rejectUnauthorized, timeoutMs), {
        retries,
        baseDelayMs,
        retryResult: () => false,
        retryError: failedBeforeSending,
        onRetry: (attempt, _delayMs, outcome) => {
            if (outcome.kind === 'error') {
                const reason = outcome.error instanceof Error ? outcome.error.message : String(outcome.error);
                opts.log?.(`Drift callback transport failure (${reason}); retrying (${attempt + 1}/${retries}).`);
            }
        },
    });
}
