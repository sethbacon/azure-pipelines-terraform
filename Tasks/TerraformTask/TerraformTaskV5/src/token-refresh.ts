/**
 * Lets `request` be called again long after the step has signed in. generateIdToken reads
 * its address from SYSTEM_OIDCREQUESTURI, and a later credential pass of the same step can
 * clear that variable (#1026), so each call gets the address that the step has now.
 *
 * generateIdToken reads the variable before it returns, so nothing else sees the restored
 * value. Call it first in `request`, before any await.
 */
export function withPresentAddress(request: () => Promise<string>): () => Promise<string> {
    const requestUri = process.env['SYSTEM_OIDCREQUESTURI'];
    return () => {
        const current = process.env['SYSTEM_OIDCREQUESTURI'];
        if (requestUri !== undefined) process.env['SYSTEM_OIDCREQUESTURI'] = requestUri;
        try {
            return request();
        } finally {
            if (current === undefined) delete process.env['SYSTEM_OIDCREQUESTURI'];
            else process.env['SYSTEM_OIDCREQUESTURI'] = current;
        }
    };
}
