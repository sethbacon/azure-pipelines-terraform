import { cacheRecheckSuite, LOGIN_PAGE, Row } from './CacheRecheckSuite';

const opa = { tool: 'opa', asset: 'opa_linux_amd64' };
const sentinel = { tool: 'sentinel', asset: 'sentinel_1.9.8_linux_amd64.zip' };
const OPA_INPUTS = { version: '1.9.8', policyAgent: 'opa' };
const SENTINEL_INPUTS = { version: '1.9.8', policyAgent: 'sentinel' };
const MIRROR_INPUTS = { downloadSource: 'mirror', mirrorBaseUrl: 'https://mirror.example.com/agents' };
const NO_GPG = { requireGpgSignature: 'false' };

const OPA = { ...opa, inputs: OPA_INPUTS };
const SENTINEL = { ...sentinel, inputs: SENTINEL_INPUTS };
const OPA_MIRROR = { ...opa, inputs: { ...OPA_INPUTS, ...MIRROR_INPUTS } };
const SENTINEL_MIRROR = { ...sentinel, inputs: { ...SENTINEL_INPUTS, ...MIRROR_INPUTS } };
const REGISTRY = { ...opa, inputs: { ...OPA_INPUTS, downloadSource: 'registry', registryUrl: 'https://registry.example.com', registryMirrorName: 'opa' } };

const ASSET = 'opa_linux_amd64';
const ZIP = '.zip';
const SUMS = '_SHA256SUMS';
const withInputs = (base: { inputs: Record<string, string> }, more: Record<string, string>) => ({ inputs: { ...base.inputs, ...more } });

const ROWS: Row[] = [
    // --- the source answers well ---
    { what: 'OPA: is verified again', ...OPA },
    { what: 'Sentinel: is verified again', ...SENTINEL, ...withInputs(SENTINEL, NO_GPG) },
    { what: 'OPA mirror: is verified again', ...OPA_MIRROR },
    { what: 'Sentinel mirror: is verified again', ...SENTINEL_MIRROR, ...withInputs(SENTINEL_MIRROR, NO_GPG) },
    { what: 'registry: is verified again', ...REGISTRY },

    // --- the source is unreachable: the cached executable stays in use ---
    { what: 'OPA: is used when the connection is refused', ...OPA, answers: { [ASSET]: { refused: true } }, warns: 'ECONNREFUSED' },
    { what: 'OPA: is used when the download has a server error', ...OPA, answers: { [ASSET]: { status: 503 } }, warns: '503' },
    { what: 'OPA: is used when the checksum is rate-limited', ...OPA, answers: { '.sha256': { status: 429 } }, warns: 'HTTP 429' },
    {
        what: 'Sentinel: is used when the certificate is not trusted', ...SENTINEL,
        answers: { [ZIP]: { error: { message: 'self-signed certificate in certificate chain', code: 'SELF_SIGNED_CERT_IN_CHAIN' } } }, warns: 'self-signed certificate',
    },
    { what: 'Sentinel: is used when the signature cannot be fetched', ...SENTINEL, answers: { '.sig': { refused: true } }, warns: 'fetch failed' },
    { what: 'OPA mirror: is used when the download has a server error', ...OPA_MIRROR, answers: { [ASSET]: { status: 503 } }, warns: 'HTTP 503' },
    { what: 'Sentinel mirror: is used when its host does not resolve', ...SENTINEL_MIRROR, unresolved: 'mirror.example.com', warns: 'getaddrinfo ENOTFOUND mirror.example.com' },
    { what: 'registry: is used when the registry is rate-limited', ...REGISTRY, answers: { '/binaries/': { status: 429 } }, warns: 'RegistryRequestFailed' },
    { what: 'registry: is used when the download has a server error', ...REGISTRY, answers: { 'storage.example.net': { status: 503 } }, warns: 'HTTP 503' },
    { what: 'registry: is used when the download host does not resolve', ...REGISTRY, unresolved: 'storage.example.net', warns: 'getaddrinfo ENOTFOUND storage.example.net' },

    // --- the source answers with something that cannot be used: the task fails ---
    { what: 'OPA: fails when the version is no longer published', ...OPA, answers: { [ASSET]: { status: 404 } }, fails: '404' },
    { what: 'OPA: fails when the download is refused', ...OPA, answers: { [ASSET]: { status: 403 } }, fails: '403' },
    { what: 'OPA: fails when the checksum file is a login page', ...OPA, answers: { '.sha256': { body: LOGIN_PAGE } }, fails: 'SHA256 checksum not found' },
    { what: 'OPA: fails when the disk is full', ...OPA, answers: { [ASSET]: { error: { message: 'ENOSPC: no space left on device, write', code: 'ENOSPC' } } }, fails: 'ENOSPC' },
    { what: 'Sentinel: fails when the signature file is a login page', ...SENTINEL, answers: { '.sig': { body: LOGIN_PAGE } }, fails: 'could not be read as a signature' },
    { what: 'Sentinel: fails when the checksums are refused', ...SENTINEL, answers: { [SUMS]: { status: 401 } }, fails: 'HTTP 401' },
    { what: 'OPA mirror: fails when it needs a sign-in', ...OPA_MIRROR, answers: { [ASSET]: { status: 401 } }, fails: 'HTTP 401' },
    {
        what: 'OPA mirror: fails when it redirects to a host that is not allowed', ...OPA_MIRROR, ...withInputs(OPA_MIRROR, { mirrorAllowedHosts: 'mirror.example.com' }),
        answers: { [ASSET]: { status: 302, location: 'https://login.example.net/' } }, fails: 'MirrorDownloadHostNotAllowed login.example.net', never: 'login.example.net',
    },
    { what: 'Sentinel mirror: fails when it no longer has the version', ...SENTINEL_MIRROR, answers: { [ZIP]: { status: 404 } }, fails: 'HTTP 404' },
    { what: 'Sentinel mirror: fails when the disk is full', ...SENTINEL_MIRROR, diskFull: true, fails: 'ENOSPC' },
    { what: 'registry: fails when it needs a sign-in', ...REGISTRY, answers: { '/binaries/': { status: 401 } }, fails: 'RegistryRequestFailed' },
    { what: 'registry: fails when it answers with a login page', ...REGISTRY, answers: { '/binaries/': { body: LOGIN_PAGE } }, fails: 'was not valid JSON' },
    { what: 'registry: fails when it gives a malformed checksum', ...REGISTRY, registry: { download_url: 'https://storage.example.net/x', sha256: 'not-a-checksum' }, fails: 'Sha256VerificationFailed' },
    { what: 'registry: fails when it gives no download URL', ...REGISTRY, registry: {}, fails: 'missing download_url' },
    { what: 'registry: fails when it gives an http download URL', ...REGISTRY, registry: { download_url: 'http://storage.example.net/x' }, fails: 'InsecureUrlRejected', never: 'storage.example.net' },
    {
        what: 'registry: fails when the download host is not allowed', ...REGISTRY, ...withInputs(REGISTRY, { registryAllowedHosts: 'registry.example.com' }),
        fails: 'RegistryDownloadHostNotAllowed storage.example.net', never: 'storage.example.net',
    },
    { what: 'registry: fails when the download is refused', ...REGISTRY, answers: { 'storage.example.net': { status: 403 } }, fails: 'HTTP 403' },

    // --- the two inputs ---
    {
        what: 'requireOnlineReverification: fails when the source is unreachable', ...OPA, ...withInputs(OPA, { requireOnlineReverification: 'true' }),
        answers: { [ASSET]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'requireOnlineReverification: names the answer, and not the source as unreachable, when it cannot be used', ...OPA_MIRROR, ...withInputs(OPA_MIRROR, { requireOnlineReverification: 'true' }),
        answers: { [ASSET]: { status: 404 } }, fails: 'PolicyAgentDownloadFailed',
    },
    {
        what: 'forceOnlineReverification: fails when the source is unreachable', ...OPA, ...withInputs(OPA, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ASSET]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails when the source is unreachable and the entry has no marker', ...OPA, ...withInputs(OPA, { forceOnlineReverification: 'true' }),
        answers: { [ASSET]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails when the version is no longer published', ...OPA, ...withInputs(OPA, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ASSET]: { status: 404 } }, fails: '404',
    },
];

cacheRecheckSuite('Policy agents', ROWS);
