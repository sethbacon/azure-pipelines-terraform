import fs = require('fs');
import tasks = require('azure-pipelines-task-lib/task');
import { randomUUID } from 'crypto';
import { EnvironmentVariableHelper, generateIdToken, writeSecretFile } from '@4cloudguru/pipeline-task-ado';

/** Below the lifetime of an Azure DevOps token, which is a few minutes. */
export const TOKEN_REFRESH_INTERVAL_MS = 4 * 60_000;

/**
 * Writes the sign-in token of a service connection to a file, and replaces it with a new
 * one until the file is deleted. The AWS SDK and Google's external_account sign-in read
 * the file again when their session ends, by default after one hour, and the first token
 * has long expired by then, so a longer apply lost its credentials (#1392).
 */
export async function writeTokenFile(
    serviceConnection: string,
    tokenFilePath: string,
    intervalMs: number = TOKEN_REFRESH_INTERVAL_MS,
): Promise<void> {
    // A later credential pass of the same step can clear this variable (#1026).
    const requestUri = process.env['SYSTEM_OIDCREQUESTURI'];
    const token = await generateIdToken(serviceConnection);
    EnvironmentVariableHelper.registerSecret(token);
    writeSecretFile(tokenFilePath, token);

    const timer = setInterval(() => {
        requestToken(serviceConnection, requestUri)
            .then(next => replaceToken(tokenFilePath, next, timer))
            .catch((error: unknown) => {
                tasks.warning(`Could not renew the sign-in token of the service connection; the next attempt is in ${intervalMs / 60_000} minutes: ${error instanceof Error ? error.message : String(error)}`);
            });
    }, intervalMs);
    // The task must be able to end while the timer is set.
    timer.unref();
}

/** generateIdToken reads the variable before it returns, so nothing else sees the restored value. */
function requestToken(serviceConnection: string, requestUri: string | undefined): Promise<string> {
    const current = process.env['SYSTEM_OIDCREQUESTURI'];
    if (requestUri !== undefined) process.env['SYSTEM_OIDCREQUESTURI'] = requestUri;
    try {
        return generateIdToken(serviceConnection);
    } finally {
        if (current === undefined) delete process.env['SYSTEM_OIDCREQUESTURI'];
        else process.env['SYSTEM_OIDCREQUESTURI'] = current;
    }
}

/** Renames a complete file into place, so that a reader never sees a part of a token. */
function replaceToken(tokenFilePath: string, token: string, timer: NodeJS.Timeout): void {
    // The step's cleanup has deleted the file: writing it again would leave a token behind.
    if (!fs.existsSync(tokenFilePath)) {
        clearInterval(timer);
        return;
    }
    EnvironmentVariableHelper.registerSecret(token);
    const next = `${tokenFilePath}.${randomUUID()}`;
    writeSecretFile(next, token);
    try {
        fs.renameSync(next, tokenFilePath);
    } catch (error) {
        fs.unlinkSync(next);
        throw error;
    }
}
