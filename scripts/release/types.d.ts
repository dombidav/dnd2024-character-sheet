import { type default as SourceManifest } from '../../packages/paper-character-sheet/static/module.json';

export interface ReleaseUrls {
    manifest?: string;
    download?: string;
}

/** One independently built and published Foundry module (tooling only). */
export interface ReleaseModule {
    key: string;
    manifest: Omit<
        typeof SourceManifest,
        'styles' | 'relationships' | 'compatibility'
    > &
        Partial<Pick<typeof SourceManifest, 'styles' | 'relationships'>> & {
            compatibility: {
                minimum: string;
                verified?: string;
                maximum: string;
            };
        };
    hasIndependentVersion?: boolean;
    isLocalOnly?: boolean;
}

/**
 * Configure the allowed release branch and automatic pushes after a successful local release.
 *
 * @example
 * const config: ReleaseConfig = { branch: 'main', shouldPushTag: true };
 */
export interface ReleaseConfig {
    /** Exact branch (default main), any current branch (*), or local-only releases (null). */
    branch?: string | null;
    /** Push the release tag with the branch (default true); ignored when branch is null. */
    shouldPushTag?: boolean;
}

/**
 * Capture one checked branch and its configured Git push remote before a release changes metadata.
 *
 * @example
 * const plan: ReleasePushPlan = { branch: 'main', remote: 'origin', shouldPushTag: true };
 */
export interface ReleasePushPlan {
    branch: string;
    remote: string;
    shouldPushTag: boolean;
}
