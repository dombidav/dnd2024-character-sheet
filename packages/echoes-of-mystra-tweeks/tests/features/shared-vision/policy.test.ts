import { describe, expect, it } from 'vitest';
import {
    canShareVision,
    isPCIdentity,
    shouldEnableNewTokenSight,
} from '../../../src/features/shared-vision/policy.ts';

describe('PC identity and creation defaults', () => {
    it('uses explicit roster membership and per-token decisions, never arbitrary friendliness or ownership', () => {
        const roster = new Set(['a']);
        expect(isPCIdentity({ actorId: 'a', role: undefined }, roster)).toBe(
            true,
        );
        expect(isPCIdentity({ actorId: 'a', role: 'npc' }, roster)).toBe(false);
        expect(isPCIdentity({ actorId: null, role: 'pc' }, roster)).toBe(true);
        expect(isPCIdentity({ actorId: 'b', role: undefined }, roster)).toBe(
            false,
        );
    });

    it('preserves a manually enabled NPC vision without making it a shared source', () => {
        expect(shouldEnableNewTokenSight(false, true)).toBe(true);
        expect(canShareVision(false, false, true, false)).toBe(false);
        expect(shouldEnableNewTokenSight(false, false)).toBe(false);
        expect(shouldEnableNewTokenSight(true, false)).toBe(true);
    });

    it('does not contribute hidden, sight-disabled, or temporary drag sources', () => {
        expect(canShareVision(true, true, true, false)).toBe(false);
        expect(canShareVision(true, false, false, false)).toBe(false);
        expect(canShareVision(true, false, true, true)).toBe(false);
    });
});
