import { cacheRecheckSuite, LOGIN_PAGE, Row } from './CacheRecheckSuite';

const docs = { tool: 'terraform-docs', asset: 'terraform-docs-v1.9.8-linux-amd64.tar.gz' };
const VERSION = { version: '1.9.8' };

const OFFICIAL = { ...docs, inputs: VERSION };
const MIRROR = { ...docs, inputs: { ...VERSION, downloadSource: 'mirror', mirrorBaseUrl: 'https://mirror.example.com/docs' } };
const REGISTRY = { ...docs, inputs: { ...VERSION, downloadSource: 'registry', registryUrl: 'https://registry.example.com', registryMirrorName: 'terraform-docs' } };

const ARCHIVE = '.tar.gz';
const SUMS = '.sha256sum';
const withInputs = (base: { inputs: Record<string, string> }, more: Record<string, string>) => ({ inputs: { ...base.inputs, ...more } });

const ROWS: Row[] = [
    // --- the source answers well ---
    { what: 'official: is verified again', ...OFFICIAL },
    { what: 'mirror: is verified again', ...MIRROR },
    { what: 'registry: is verified again', ...REGISTRY },

    // --- the source is unreachable: the cached executable stays in use ---
    { what: 'official: is used when the connection is refused', ...OFFICIAL, answers: { [ARCHIVE]: { refused: true } }, warns: 'ECONNREFUSED' },
    {
        what: 'official: is used when the certificate is not trusted', ...OFFICIAL,
        answers: { [ARCHIVE]: { error: { message: 'self-signed certificate in certificate chain', code: 'SELF_SIGNED_CERT_IN_CHAIN' } } }, warns: 'self-signed certificate',
    },
    { what: 'official: is used when the download has a server error', ...OFFICIAL, answers: { [ARCHIVE]: { status: 503 } }, warns: '503' },
    { what: 'official: is used when the checksums are rate-limited', ...OFFICIAL, answers: { [SUMS]: { status: 429 } }, warns: 'HTTP 429' },
    { what: 'mirror: is used when the download has a server error', ...MIRROR, answers: { [ARCHIVE]: { status: 503 } }, warns: 'HTTP 503' },
    { what: 'mirror: is used when its host does not resolve', ...MIRROR, unresolved: 'mirror.example.com', warns: 'getaddrinfo ENOTFOUND mirror.example.com' },
    { what: 'registry: is used when the registry is rate-limited', ...REGISTRY, answers: { '/binaries/': { status: 429 } }, warns: 'RegistryRequestFailed' },
    { what: 'registry: is used when the download has a server error', ...REGISTRY, answers: { [ARCHIVE]: { status: 503 } }, warns: 'HTTP 503' },
    { what: 'registry: is used when the download host does not resolve', ...REGISTRY, unresolved: 'storage.example.net', warns: 'getaddrinfo ENOTFOUND storage.example.net' },

    // --- the source answers with something that cannot be used: the task fails ---
    { what: 'official: fails when the version is no longer published', ...OFFICIAL, answers: { [ARCHIVE]: { status: 404 } }, fails: '404' },
    { what: 'official: fails when the download is refused', ...OFFICIAL, answers: { [ARCHIVE]: { status: 403 } }, fails: '403' },
    { what: 'official: fails when the checksum file is a login page', ...OFFICIAL, answers: { [SUMS]: { body: LOGIN_PAGE } }, fails: 'SHA256 checksum not found' },
    { what: 'official: fails when the disk is full', ...OFFICIAL, answers: { [ARCHIVE]: { error: { message: 'ENOSPC: no space left on device, write', code: 'ENOSPC' } } }, fails: 'ENOSPC' },
    { what: 'mirror: fails when it needs a sign-in', ...MIRROR, answers: { [ARCHIVE]: { status: 401 } }, fails: 'HTTP 401' },
    { what: 'mirror: fails when it no longer has the version', ...MIRROR, answers: { [ARCHIVE]: { status: 404 } }, fails: 'HTTP 404' },
    {
        what: 'mirror: fails when it redirects to a host that is not allowed', ...MIRROR, ...withInputs(MIRROR, { mirrorAllowedHosts: 'mirror.example.com' }),
        answers: { [ARCHIVE]: { status: 302, location: 'https://login.example.net/' } }, fails: 'MirrorDownloadHostNotAllowed login.example.net', never: 'login.example.net',
    },
    { what: 'mirror: fails when the disk is full', ...MIRROR, diskFull: true, fails: 'ENOSPC' },
    { what: 'registry: fails when it needs a sign-in', ...REGISTRY, answers: { '/binaries/': { status: 401 } }, fails: 'RegistryRequestFailed' },
    { what: 'registry: fails when it answers with a login page', ...REGISTRY, answers: { '/binaries/': { body: LOGIN_PAGE } }, fails: 'was not valid JSON' },
    { what: 'registry: fails when it gives a malformed checksum', ...REGISTRY, registry: { download_url: 'https://storage.example.net/x', sha256: 'not-a-checksum' }, fails: 'Sha256VerificationFailed' },
    { what: 'registry: fails when it gives no download URL', ...REGISTRY, registry: {}, fails: 'missing download_url' },
    { what: 'registry: fails when it gives an http download URL', ...REGISTRY, registry: { download_url: 'http://storage.example.net/x' }, fails: 'InsecureUrlRejected', never: 'storage.example.net' },
    {
        what: 'registry: fails when the download host is not allowed', ...REGISTRY, ...withInputs(REGISTRY, { registryAllowedHosts: 'registry.example.com' }),
        fails: 'RegistryDownloadHostNotAllowed storage.example.net', never: 'storage.example.net',
    },
    { what: 'registry: fails when the download is refused', ...REGISTRY, answers: { [ARCHIVE]: { status: 403 } }, fails: 'HTTP 403' },

    // --- the two inputs ---
    {
        what: 'requireOnlineReverification: fails when the source is unreachable', ...OFFICIAL, ...withInputs(OFFICIAL, { requireOnlineReverification: 'true' }),
        answers: { [ARCHIVE]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'requireOnlineReverification: names the answer, and not the source as unreachable, when it cannot be used', ...MIRROR, ...withInputs(MIRROR, { requireOnlineReverification: 'true' }),
        answers: { [ARCHIVE]: { status: 404 } }, fails: 'TerraformDocsDownloadFailed',
    },
    {
        what: 'forceOnlineReverification: fails when the source is unreachable', ...OFFICIAL, ...withInputs(OFFICIAL, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ARCHIVE]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails when the source is unreachable and the entry has no marker', ...OFFICIAL, ...withInputs(OFFICIAL, { forceOnlineReverification: 'true' }),
        answers: { [ARCHIVE]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails when the version is no longer published', ...OFFICIAL, ...withInputs(OFFICIAL, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ARCHIVE]: { status: 404 } }, fails: '404',
    },
];

cacheRecheckSuite('terraform-docs', ROWS);
