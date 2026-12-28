// SHARED MODULE: intentionally duplicated across TerraformInstallerV1/src,
// PolicyAgentInstallerV1/src and TerraformDocsInstallerV1/src. CI
// (scripts/check-shared-modules.js) enforces that the copies stay byte-identical,
// so a change here MUST be applied to ALL THREE copies.
import { HttpError, isRetryableHttpStatus } from '@4cloudguru/pipeline-task-core';

/**
 * The source could not be reached or could not answer: a network, DNS or TLS failure, a
 * timeout, HTTP 5xx or 429. Only this may leave a cached binary in use without
 * re-verification. Anything else is an answer from the source, and is not.
 */
export class SourceUnreachableError extends Error {
    constructor(message: string) { super(message); this.name = 'SourceUnreachableError'; }
}

// tools.downloadTool passes a socket or TLS error on as Node made it, and has messages of its
// own for the rest. A full disk has a code too, so the codes that count are named here.
const CONNECTION_CODE = /^(ECONN(REFUSED|RESET|ABORTED)|E(HOST|NET)(UNREACH|DOWN)|ETIMEDOUT|EPIPE|EPROTO)$|^ERR_(SSL|TLS)_|CERT|^UNABLE_TO_|^(INVALID_CA|INVALID_PURPOSE|PATH_LENGTH_EXCEEDED)$/;
const CONNECTION_MESSAGE = /^(Request timeout: |Aborted$|Incoming message read stream was Aborted )/;

export function isSourceUnreachable(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    if (error instanceof SourceUnreachableError) return true;
    // A failed lookup. The shared client re-throws one made for a download host as an
    // HttpError that keeps only the message.
    if (error.message.startsWith('getaddrinfo ')) return true;
    // The shared client marks a timeout, 5xx and 429 as worth repeating, and nothing else.
    if (error instanceof HttpError) return error.retryable;
    // What fetch() rejects with when there is no answer, or when the answer breaks off.
    if (error instanceof TypeError) return error.message === 'fetch failed' || error.message === 'terminated';
    const { httpStatusCode, code, syscall } = error as NodeJS.ErrnoException & { httpStatusCode?: number };
    if (httpStatusCode !== undefined) return isRetryableHttpStatus(httpStatusCode);
    return syscall === 'connect' || CONNECTION_CODE.test(code ?? '') || CONNECTION_MESSAGE.test(error.message);
}

/** The same failure with another message. Keeps whether the source was unreachable. */
export function reworded(error: unknown, message: string): Error {
    return isSourceUnreachable(error) ? new SourceUnreachableError(message) : new Error(message);
}
