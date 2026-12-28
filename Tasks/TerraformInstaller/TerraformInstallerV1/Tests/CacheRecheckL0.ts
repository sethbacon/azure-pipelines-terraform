import { cacheRecheckSuite, LOGIN_PAGE, Row } from './CacheRecheckSuite';

const terraform = { tool: 'terraform', asset: 'terraform_1.9.8_linux_amd64.zip' };
const tofu = { tool: 'tofu', asset: 'tofu_1.9.8_linux_amd64.zip' };
const VERSION = { terraformVersion: '1.9.8' };
const NO_GPG = { requireGpgSignature: 'false' };

const HASHICORP = { ...terraform, inputs: VERSION };
const MIRROR = { ...terraform, inputs: { ...VERSION, downloadSource: 'mirror', mirrorBaseUrl: 'https://mirror.example.com/tf' } };
const REGISTRY = { ...terraform, inputs: { ...VERSION, downloadSource: 'registry', registryUrl: 'https://registry.example.com', registryMirrorName: 'terraform' } };
const TOFU = { ...tofu, inputs: { ...VERSION, binary: 'tofu', cosignSource: 'ambient' } };

const ZIP = '.zip';
const SUMS = '_SHA256SUMS';
const withInputs = (base: { inputs: Record<string, string> }, more: Record<string, string>) => ({ inputs: { ...base.inputs, ...more } });

const ROWS: Row[] = [
    // --- the source answers well ---
    { what: 'HashiCorp: is verified again', ...HASHICORP, ...withInputs(HASHICORP, NO_GPG) },
    { what: 'mirror: is verified again', ...MIRROR, ...withInputs(MIRROR, NO_GPG) },
    { what: 'registry: is verified again', ...REGISTRY },
    { what: 'OpenTofu: is verified again', ...TOFU, ...withInputs(TOFU, { requireCosignVerification: 'false' }) },

    // --- the source is unreachable: the cached executable stays in use ---
    { what: 'HashiCorp: is used when the connection is refused', ...HASHICORP, answers: { [ZIP]: { refused: true } }, warns: 'ECONNREFUSED' },
    { what: 'HashiCorp: is used when the download breaks off', ...HASHICORP, answers: { [ZIP]: { error: { message: 'Aborted' } } }, warns: 'Aborted' },
    {
        what: 'HashiCorp: is used when the certificate is not trusted', ...HASHICORP,
        answers: { [ZIP]: { error: { message: 'self-signed certificate in certificate chain', code: 'SELF_SIGNED_CERT_IN_CHAIN' } } }, warns: 'self-signed certificate',
    },
    { what: 'HashiCorp: is used when the download has a server error', ...HASHICORP, answers: { [ZIP]: { status: 503 } }, warns: '503' },
    { what: 'HashiCorp: is used when the download is rate-limited', ...HASHICORP, answers: { [ZIP]: { status: 429 } }, warns: '429' },
    { what: 'HashiCorp: is used when the checksums have a server error', ...HASHICORP, answers: { [SUMS]: { status: 503 } }, warns: 'HTTP 503' },
    { what: 'HashiCorp: is used when the signature cannot be fetched', ...HASHICORP, answers: { '.sig': { refused: true } }, warns: 'fetch failed' },
    { what: 'mirror: is used when the download has a server error', ...MIRROR, answers: { [ZIP]: { status: 503 } }, warns: 'HTTP 503' },
    { what: 'mirror: is used when the connection is refused', ...MIRROR, answers: { [ZIP]: { refused: true } }, warns: 'fetch failed' },
    { what: 'mirror: is used when its host does not resolve', ...MIRROR, unresolved: 'mirror.example.com', warns: 'getaddrinfo ENOTFOUND mirror.example.com' },
    { what: 'registry: is used when the registry is rate-limited', ...REGISTRY, answers: { '/binaries/': { status: 429 } }, warns: 'RegistryRequestFailed' },
    { what: 'registry: is used when the registry refuses the connection', ...REGISTRY, answers: { '/binaries/': { refused: true } }, warns: 'fetch failed' },
    { what: 'registry: is used when the download has a server error', ...REGISTRY, answers: { [ZIP]: { status: 503 } }, warns: 'HTTP 503' },
    { what: 'registry: is used when the download host does not resolve', ...REGISTRY, unresolved: 'storage.example.net', warns: 'getaddrinfo ENOTFOUND storage.example.net' },
    { what: 'OpenTofu: is used when the connection is refused', ...TOFU, answers: { [ZIP]: { refused: true } }, warns: 'ECONNREFUSED' },
    { what: 'OpenTofu: is used when the signature has a server error', ...TOFU, answers: { '.sig': { status: 503 } }, warns: 'HTTP 503' },
    { what: 'OpenTofu: is used when the certificate cannot be fetched', ...TOFU, answers: { '.sig': { body: 'sig' }, '.pem': { refused: true } }, warns: 'fetch failed' },

    // --- the source answers with something that cannot be used: the task fails ---
    { what: 'HashiCorp: fails when the signature file is a login page', ...HASHICORP, answers: { '.sig': { body: LOGIN_PAGE } }, fails: 'could not be read as a signature' },
    { what: 'HashiCorp: fails when the download is refused', ...HASHICORP, answers: { [ZIP]: { status: 403 } }, fails: '403' },
    { what: 'HashiCorp: fails when the version is no longer published', ...HASHICORP, answers: { [ZIP]: { status: 404 } }, fails: '404' },
    { what: 'HashiCorp: fails when the checksums are refused', ...HASHICORP, answers: { [SUMS]: { status: 401 } }, fails: 'HTTP 401' },
    {
        what: 'HashiCorp: fails when the disk is full', ...HASHICORP,
        answers: { [ZIP]: { error: { message: 'ENOSPC: no space left on device, write', code: 'ENOSPC' } } }, fails: 'ENOSPC',
    },
    { what: 'mirror: fails when it no longer has the version', ...MIRROR, answers: { [ZIP]: { status: 404 } }, fails: 'HTTP 404' },
    { what: 'mirror: fails when it needs a sign-in', ...MIRROR, answers: { [ZIP]: { status: 401 } }, fails: 'HTTP 401' },
    { what: 'mirror: fails when the checksum file is a login page', ...MIRROR, ...withInputs(MIRROR, NO_GPG), answers: { [SUMS + '.sig']: { status: 404 }, [SUMS]: { body: LOGIN_PAGE } }, fails: 'SHA256 checksum not found' },
    { what: 'mirror: fails when the checksum file redirects to a sign-in host', ...MIRROR, answers: { [SUMS]: { status: 302, location: 'https://login.example.net/' } }, fails: 'off-host redirect' },
    {
        what: 'mirror: fails when it redirects to a host that is not allowed', ...MIRROR, ...withInputs(MIRROR, { mirrorAllowedHosts: 'mirror.example.com' }),
        answers: { [ZIP]: { status: 302, location: 'https://login.example.net/' } }, fails: 'MirrorDownloadHostNotAllowed login.example.net', never: 'login.example.net',
    },
    { what: 'mirror: fails when the disk is full', ...MIRROR, diskFull: true, fails: 'ENOSPC' },
    { what: 'registry: fails when it needs a sign-in', ...REGISTRY, answers: { '/binaries/': { status: 401 } }, fails: 'RegistryRequestFailed' },
    { what: 'registry: fails when it answers with a login page', ...REGISTRY, answers: { '/binaries/': { body: LOGIN_PAGE } }, fails: 'was not valid JSON' },
    { what: 'registry: fails when it gives a malformed checksum', ...REGISTRY, registry: { download_url: 'https://storage.example.net/x.zip', sha256: 'not-a-checksum' }, fails: 'Sha256VerificationFailed' },
    { what: 'registry: fails when the checksum is not text', ...REGISTRY, registry: { download_url: 'https://storage.example.net/x.zip', sha256: { value: 'x' } }, fails: 'toLowerCase' },
    { what: 'registry: fails when it gives no download URL', ...REGISTRY, registry: {}, fails: 'missing download_url' },
    { what: 'registry: fails when it gives an http download URL', ...REGISTRY, registry: { download_url: 'http://storage.example.net/x.zip' }, fails: 'InsecureUrlRejected', never: 'storage.example.net' },
    {
        what: 'registry: fails when the download host is not allowed', ...REGISTRY, ...withInputs(REGISTRY, { registryAllowedHosts: 'registry.example.com' }),
        fails: 'RegistryDownloadHostNotAllowed storage.example.net', never: 'storage.example.net',
    },
    { what: 'registry: fails when the download is refused', ...REGISTRY, answers: { [ZIP]: { status: 403 } }, fails: 'HTTP 403' },
    { what: 'OpenTofu: fails when the version is no longer published', ...TOFU, answers: { [ZIP]: { status: 404 } }, fails: '404' },
    { what: 'OpenTofu: fails when the signature is refused', ...TOFU, answers: { '.sig': { status: 403 } }, fails: 'HTTP 403' },

    // --- the two inputs ---
    {
        what: 'requireOnlineReverification: fails when the source is unreachable', ...HASHICORP, ...withInputs(HASHICORP, { requireOnlineReverification: 'true' }),
        answers: { [ZIP]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'requireOnlineReverification: names the answer, and not the source as unreachable, when it cannot be used', ...MIRROR, ...withInputs(MIRROR, { requireOnlineReverification: 'true' }),
        answers: { [ZIP]: { status: 404 } }, fails: 'TerraformDownloadFailed',
    },
    {
        what: 'forceOnlineReverification: fails when the source is unreachable', ...HASHICORP, ...withInputs(HASHICORP, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ZIP]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails when the source is unreachable and the entry has no marker', ...HASHICORP, ...withInputs(HASHICORP, { forceOnlineReverification: 'true' }),
        answers: { [ZIP]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails for OpenTofu when the source is unreachable', ...TOFU, ...withInputs(TOFU, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ZIP]: { refused: true } }, fails: 'CachedToolReverificationSourceUnreachable',
    },
    {
        what: 'forceOnlineReverification: fails when the version is no longer published', ...HASHICORP, ...withInputs(HASHICORP, { forceOnlineReverification: 'true' }), marker: true,
        answers: { [ZIP]: { status: 404 } }, fails: '404',
    },
];

cacheRecheckSuite('Terraform and OpenTofu', ROWS);
