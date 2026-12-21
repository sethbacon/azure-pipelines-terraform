/**
 * The pinned sigstore/cosign release, and the per-platform SHA256 digest of each
 * release asset the task-managed cosign install is allowed to use (#1027/#1118).
 *
 * WHY THIS FILE EXISTS. OpenTofu's only authenticity anchor in this extension is
 * the external `cosign` binary. Resolving it from the agent's ambient PATH means
 * `requireCosignVerification: true` -- the shipped default -- can be satisfied by
 * anything named `cosign` that exits 0, so a prior or concurrent job on a
 * persistent agent with PATH write access converts a default-on cryptographic
 * control into a no-op while the log still reports success. A verifier the task
 * installed and hashed ITSELF is the only form of that control that verifies
 * something; this table is what "hashed itself" means.
 *
 * PROVENANCE OF THESE DIGESTS -- DO NOT HAND-EDIT, RE-FETCH.
 *   source file: https://github.com/sigstore/cosign/releases/download/v3.1.7/cosign_checksums.txt
 *   release tag: v3.1.7   (published 2026-12-17)
 *   fetched:     2026-12-21 (verbatim, via curl; the six entries below are copied
 *                unmodified from that file's `cosign-<os>-<arch>[.exe]` rows)
 *   verified:    the file's Sigstore bundle (cosign_checksums.txt.sigstore.json)
 *                with the previously pinned cosign v3.1.3, against the identity
 *                cosign's own release-verification docs give
 *                (keyless@projectsigstore.iam.gserviceaccount.com, issuer
 *                https://accounts.google.com); each of the six assets was also
 *                downloaded and hashed against it
 *
 * Every digest below is the digest of the RAW RELEASE ASSET as published --
 * cosign ships the executable itself, not an archive, so the file this task
 * downloads is the file this table names.
 *
 * ROTATION. `.github/workflows/weekly-security.yml`'s `cosign-pin-freshness` job
 * compares COSIGN_PINNED_TAG with the current sigstore/cosign release every week
 * and fails (opening an issue) once the pin is more than
 * COSIGN_PIN_MAX_MINORS_BEHIND minor releases or COSIGN_PIN_MAX_DAYS_BEHIND days
 * behind. Rotating the pin means re-fetching the URL above and replacing the tag,
 * version, release date AND all six digests together -- a partial edit produces a
 * table that verifies nothing on the platforms it was not updated for.
 *
 * Deliberately dependency-free (no azure-pipelines-task-lib, no node built-ins
 * beyond none at all): it is a data table plus two pure lookups, so its unit test
 * and the freshness job can both load it without an agent.
 */

/** The pinned sigstore/cosign release tag, exactly as it appears in the download URL. */
export const COSIGN_PINNED_TAG = 'v3.1.7';

/** The same release without the leading `v` -- the tool-cache version key. */
export const COSIGN_PINNED_VERSION = '3.1.7';

/** Publication date (UTC) of COSIGN_PINNED_TAG, as reported by the GitHub releases API. */
export const COSIGN_PINNED_RELEASE_DATE = '2026-12-17';

/** Staleness budget enforced by the weekly `cosign-pin-freshness` job. */
export const COSIGN_PIN_MAX_MINORS_BEHIND = 2;
export const COSIGN_PIN_MAX_DAYS_BEHIND = 120;

/**
 * SHA256 of every `cosign-<os>-<arch>` asset published for COSIGN_PINNED_TAG that
 * this task can ever ask for -- copied verbatim from the `cosign_checksums.txt`
 * named in the header.
 *
 * sigstore publishes no `cosign-linux-386`, no `cosign-darwin-arm`, and no
 * Windows asset other than amd64, so those platform/arch combinations have no
 * entry and resolveCosignPin() returns undefined for them: the caller must fail
 * closed or be told to opt into `cosignSource: ambient`, never silently fall back
 * to PATH.
 *
 * A Map, not an object literal, because it is read by a COMPUTED key -- the #884
 * prototype-chain class. An object literal indexed by cosignAssetName()'s result
 * would resolve an inherited Object.prototype member instead of missing, and the
 * `sha256 ? ... : undefined` not-found branch below would never fire. Today's key
 * charset makes that unreachable, but the structural immunity costs nothing and
 * is what the rest of this repository's lookup tables already use.
 */
const COSIGN_ASSET_SHA256: ReadonlyMap<string, string> = new Map([
    ['cosign-darwin-amd64', '95e7b4de8ede9874d7e3550e80ba792341490fa6ad33b8dd704dec9fa86943b6'],
    ['cosign-darwin-arm64', 'b631fe3891235e5359c0564b789b958862b36cb16ef476954caac7e57c150522'],
    ['cosign-linux-amd64', '51c91de4d1a42872db0067b48518175e8cb08f6c1d53c21bdc8cb1c552f53afe'],
    ['cosign-linux-arm', '7dd158cb3845c25ff11f5c77b5aaaba22aa8cfeba4c891df0b7480127aca96ad'],
    ['cosign-linux-arm64', 'c84ae4e7cf6e53144927a255cc74f160d737d916332d2e78eec681ec33b90977'],
    ['cosign-windows-amd64.exe', 'be12bfd0f59136ea1c044edbca976a15b448a931239c58e020edc90dd6721695'],
]);

export interface CosignPin {
    /** The release-asset file name, which is also the cached executable's name. */
    assetName: string;
    /** Lower-case hex SHA256 the downloaded asset must match. */
    sha256: string;
}

/**
 * Maps a Node `os.arch()` value onto cosign's own release-asset architecture
 * token. Deliberately separate from terraform-installer.ts's getArchString():
 * that one names HashiCorp/OpenTofu archive architectures, and importing it here
 * would make cosign-verifier.ts <-> terraform-installer.ts a require cycle. The
 * two vocabularies agreeing today is a coincidence this file must not depend on.
 */
export function cosignArchToken(nodeArch: string): string | undefined {
    switch (nodeArch) {
        case 'x64': return 'amd64';
        case 'arm64': return 'arm64';
        case 'arm': return 'arm';
        default: return undefined;
    }
}

/**
 * The asset name cosign publishes for a platform/arch pair, in cosign's naming
 * (`cosign-<os>-<arch>`, with `.exe` on Windows). `platform` is the value
 * getPlatformString() produces: darwin | linux | windows.
 */
export function cosignAssetName(platform: string, nodeArch: string): string | undefined {
    const arch = cosignArchToken(nodeArch);
    if (!arch) return undefined;
    return platform === 'windows' ? `cosign-windows-${arch}.exe` : `cosign-${platform}-${arch}`;
}

/**
 * The pinned asset + digest for this agent, or undefined when the pinned release
 * publishes nothing for it. Returning undefined rather than throwing keeps this
 * module free of the task-lib error types; the caller decides how to fail.
 */
export function resolveCosignPin(platform: string, nodeArch: string): CosignPin | undefined {
    const assetName = cosignAssetName(platform, nodeArch);
    if (!assetName) return undefined;
    const sha256 = COSIGN_ASSET_SHA256.get(assetName);
    return sha256 ? { assetName, sha256 } : undefined;
}

/** Every (assetName, sha256) pair in the pinned table -- the freshness/table tests read this. */
export function cosignPinnedAssets(): ReadonlyArray<CosignPin> {
    return [...COSIGN_ASSET_SHA256].map(([assetName, sha256]) => ({ assetName, sha256 }));
}
