import tasks = require('azure-pipelines-task-lib/task');
import { snRequest, withRetry } from './servicenow-http';
import { baseUrl } from './servicenow-client';
import { toSingleLogLine } from './log-markers';

/**
 * Obtain an OAuth token from ServiceNow using client credentials grant.
 * Masks clientSecret immediately (it's user input, not yet registered by the
 * caller) and the returned token via tasks.setSecret.
 */
export async function getOAuthToken(instance: string, clientId: string, clientSecret: string): Promise<string> {
    tasks.setSecret(clientSecret);
    // Built through baseUrl() rather than repeating the host here, so the single
    // @egress-reviewed helper covers this destination too (#1046). A second
    // hand-written copy of the host string is a second thing to review, and it
    // was the only ServiceNow URL in this task not going through the helper.
    const url = `${baseUrl(instance)}/oauth_token.do`;
    const params = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
    });
    try {
        // The client_credentials grant is idempotent (a repeat just issues a
        // fresh token), so it is retried on a transient failure like every
        // other network call in this task (#562).
        const response = await withRetry(() => snRequest('POST', url, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
            // #647: a reflected-parameter error body from oauth_token.do must not
            // echo the client secret into the unmasked task-failure message —
            // scrub every serialization the reflection can realistically take,
            // before the transport truncates and interpolates the body:
            // - raw (server reflects the decoded value)
            // - the EXACT application/x-www-form-urlencoded wire form the body
            //   carries (URLSearchParams: space -> '+', !~'() encoded) — NOT
            //   encodeURIComponent, whose output diverges for those characters
            // - percent-encoded (a server that re-encodes via encodeURIComponent)
            // - JSON-string-escaped (a JSON error body reflecting the value)
            scrubValues: [
                clientSecret,
                new URLSearchParams({ s: clientSecret }).toString().slice(2),
                encodeURIComponent(clientSecret),
                JSON.stringify(clientSecret).slice(1, -1),
            ],
        }), {
            log: (message) => console.log(toSingleLogLine(`[WARN] ${message}`)),
        });
        const token = response.data.access_token as string;
        tasks.setSecret(token);
        return token;
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(tasks.loc('OAuthTokenError', msg));
    }
}

/**
 * Build a Basic auth header value from username and password.
 * Masks the password via tasks.setSecret before encoding, and separately masks
 * the base64-encoded credentials themselves -- ADO's log masking matches
 * literal registered strings, so the encoded form needs its own registration
 * even though the plain password is already masked.
 */
export function basicAuthHeader(user: string, pass: string): string {
    tasks.setSecret(pass);
    const credentials = Buffer.from(`${user}:${pass}`).toString('base64');
    tasks.setSecret(credentials);
    return `Basic ${credentials}`;
}

/**
 * Return the standard JSON/Accept headers plus an Authorization header for
 * either OAuth bearer or Basic auth.
 */
export function getAuthHeaders(
    authType: string,
    opts: { accessToken?: string; username?: string; password?: string },
): Record<string, string> {
    if (authType === 'oauth') {
        if (!opts.accessToken) {
            throw new Error(tasks.loc('OAuthAccessTokenRequired'));
        }
        return {
            Authorization: `Bearer ${opts.accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        };
    } else if (authType === 'basic') {
        if (!opts.username || !opts.password) {
            throw new Error(tasks.loc('BasicAuthCredentialsRequired'));
        }
        return {
            Authorization: basicAuthHeader(opts.username, opts.password),
            'Content-Type': 'application/json',
            Accept: 'application/json',
        };
    } else {
        throw new Error(tasks.loc('UnsupportedAuthType', authType));
    }
}
