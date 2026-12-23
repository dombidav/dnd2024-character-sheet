import { isDeepStrictEqual } from 'node:util';
import { afterEach, expect, it, vi } from 'vitest';
import { canUndoShipChange } from '../../../src/features/ship-manifest/ship-commit.ts';
import { SHIP_SUBTYPE } from '../../../src/features/ship-manifest/ship-model.ts';
import { type ShipUndo } from '../../../src/features/ship-manifest/ship-undo.types.js';

afterEach(() => vi.unstubAllGlobals());

it('allows undo after unrelated modifications and rejects stale affected values or revisions', () => {
    vi.stubGlobal('foundry', {
        utils: {
            getProperty: (
                object: { system: Record<string, unknown> },
                key: string,
            ) => object.system[key.slice(7)],
            diffObject: (a: object, b: object) =>
                isDeepStrictEqual(a, b) ? {} : { different: true },
        },
    });
    const revisions = {
        ship: '',
        note: '',
        crew: '',
        cargo: 'after',
        rations: '',
        combat: 'after',
        maintenance: '',
        voyage: '',
    };
    const undo: ShipUndo = {
        id: 'after',
        scope: 'combat',
        summary: 'Shot',
        revisions,
        relatedScopes: ['cargo'],
        watched: ['combat', 'cargo'],
        changes: [
            {
                key: 'system.cargo',
                before: [{ quantity: 3 }],
                after: [{ quantity: 2 }],
            },
        ],
    };
    const system = {
        revisions: { ...revisions, note: 'later' },
        cargo: [{ quantity: 2 }],
    };
    const actor = {
        type: SHIP_SUBTYPE,
        system,
        _source: { system },
    } as unknown as foundry.documents.Actor;
    expect(canUndoShipChange(actor, undo)).toBe(true);
    system.cargo = [{ quantity: 1 }];
    expect(canUndoShipChange(actor, undo)).toBe(false);
    system.cargo = [{ quantity: 2 }];
    system.revisions.crew = 'later';
    expect(canUndoShipChange(actor, undo)).toBe(true);
    system.revisions.cargo = 'later';
    expect(canUndoShipChange(actor, undo)).toBe(false);
});
