import { describe, expect, it } from 'vitest';
import { validateChannelUpdate } from '../update-release-channel.ts';

describe('independent Foundry update channels', () => {
    const current = { id: 'ship-vehicle-sheet', version: '1.2.3' };

    it.each(['1.2.3', '1.2.4', '1.10.0', '2.0.0'])(
        'accepts retries and increasing stable versions: %s',
        (version) => {
            expect(() =>
                validateChannelUpdate(current, { ...current, version }),
            ).not.toThrow();
        },
    );

    it.each(['0.9.9', '1.1.9', '1.2.2'])(
        'rejects a stale retry that would downgrade the channel: %s',
        (version) => {
            expect(() =>
                validateChannelUpdate(current, { ...current, version }),
            ).toThrow('downgrade');
        },
    );

    it('rejects a different module even when its version is newer', () => {
        expect(() =>
            validateChannelUpdate(current, {
                id: 'paper-character-sheet',
                version: '2.0.0',
            }),
        ).toThrow('another module');
    });

    it.each([
        null,
        {},
        { id: 'unknown', version: '1.2.3' },
        { ...current, version: '1.2.3-beta.1' },
    ])('rejects invalid current or incoming manifests', (manifest) => {
        expect(() => validateChannelUpdate(current, manifest)).toThrow();
        expect(() => validateChannelUpdate(manifest, current)).toThrow();
    });
});
