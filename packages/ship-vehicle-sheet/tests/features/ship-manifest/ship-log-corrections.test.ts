import { afterEach, expect, it, vi } from 'vitest';
import { MODULE_ID } from '../../../src/module-id.ts';
import {
    buildLogCorrectionUpdate,
    getLogCorrections,
} from '../../../src/features/ship-manifest/ship-log-corrections.ts';
import {
    clearShipLog,
    commitShipChange,
    getRevertReceiptId,
} from '../../../src/features/ship-manifest/ship-commit.ts';
import { SHIP_SUBTYPE } from '../../../src/features/ship-manifest/ship-model.ts';
import { type ShipReceipt } from '../../../src/features/ship-manifest/ship.types.js';
import { type ShipUndo } from '../../../src/features/ship-manifest/ship-undo.types.js';

const revisions = {
    ship: '',
    crew: '',
    cargo: 'restocked',
    rations: '',
    combat: 'later-shot',
    maintenance: '',
    voyage: '',
    note: '',
};
const shot: ShipUndo = {
    id: 'first-shot',
    scope: 'combat',
    summary: 'Fired cannon',
    revisions,
    relatedScopes: ['cargo'],
    changes: [
        {
            key: 'system.combat',
            before: { shots: [] },
            after: { shots: ['first-shot'] },
        },
        {
            key: 'system.cargo',
            before: [{ id: 'rounds', quantity: 3 }],
            after: [{ id: 'rounds', quantity: 2 }],
        },
    ],
};

afterEach(() => vi.unstubAllGlobals());

it('clears the log, recent activity and undo together only for a GM', async () => {
    class ForcedDeletion {}
    vi.stubGlobal('foundry', { data: { operators: { ForcedDeletion } } });
    const user = { isGM: false };
    vi.stubGlobal('game', { user });
    const update = vi.fn(async () => actor);
    const actor = {
        isOwner: true,
        update,
    } as unknown as foundry.documents.Actor;

    await expect(clearShipLog(actor)).rejects.toThrow('Only a GM');
    expect(update).not.toHaveBeenCalled();
    user.isGM = true;
    await clearShipLog(actor);
    expect(update).toHaveBeenCalledExactlyOnceWith({
        [`flags.${MODULE_ID}.log`]: expect.any(ForcedDeletion),
        [`flags.${MODULE_ID}.undo`]: expect.any(ForcedDeletion),
        'system.recent': [],
    });
});

it('refunds the original ammunition on top of current stock and leaves later shots and other cargo intact', () => {
    const cargo = [
        { id: 'other', quantity: 6 },
        { id: 'rounds', quantity: 20 },
    ];
    const corrections = getLogCorrections(shot);
    expect(corrections).toHaveLength(1);
    expect(buildLogCorrectionUpdate(corrections, () => cargo)).toEqual({
        'system.cargo': [
            { id: 'other', quantity: 6 },
            { id: 'rounds', quantity: 21 },
        ],
    });
    expect(cargo[1]?.quantity).toBe(20);
    expect(() =>
        buildLogCorrectionUpdate(corrections, () => cargo.slice(0, 1)),
    ).toThrow('no longer available');
});

it('preserves later additions to treasury and rejects an out-of-range correction or a stale text replacement', () => {
    const treasury = { key: 'system.treasury.gp', before: 10, after: 17 };
    expect(buildLogCorrectionUpdate([treasury], () => 37)).toEqual({
        'system.treasury.gp': 30,
    });
    expect(() => buildLogCorrectionUpdate([treasury], () => 3)).toThrow(
        'allowed range',
    );
    expect(() =>
        buildLogCorrectionUpdate(
            [{ key: 'name', before: 'Old', after: 'New' }],
            () => 'Later',
        ),
    ).toThrow('changed again');
});

it('saves the compensation and receipt together and rejects a second reversion', async () => {
    vi.stubGlobal('game', { user: { isGM: true, name: 'GM' } });
    vi.stubGlobal('foundry', {
        utils: {
            getProperty: (object: { system: unknown }, key: string) =>
                key === 'system.cargo'
                    ? [{ id: 'rounds', quantity: 20 }]
                    : undefined,
        },
    });
    const original: ShipReceipt = {
        id: shot.id,
        at: 1,
        user: 'GM',
        scope: 'combat',
        previous: '',
        summary: shot.summary,
        detail: '1 round spent',
        corrections: getLogCorrections(shot),
    };
    const log: Record<string, ShipReceipt> = { [shot.id]: original };
    const system = { revisions, recent: [original] };
    const correctionId = getRevertReceiptId(shot.id);
    const receiptPath = `flags.${MODULE_ID}.log.${correctionId}`;
    const update = vi.fn(async (changes: Record<string, unknown>) => {
        log[correctionId] = changes[receiptPath] as ShipReceipt;
        return actor;
    });
    const actor = {
        type: SHIP_SUBTYPE,
        isOwner: true,
        system,
        _source: { system },
        update,
        getFlag: (_module: string, key: string) =>
            key === 'log' ? log : undefined,
    } as unknown as foundry.documents.Actor;
    const change = {
        scope: 'cargo' as const,
        watched: ['cargo'] as const,
        isGmOnly: true,
        revertOf: shot.id,
        summary: 'Reverted Fired cannon',
        detail: '',
        update: {},
    };
    await commitShipChange(actor, revisions, change, correctionId);
    expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
            'system.cargo': [{ id: 'rounds', quantity: 21 }],
            'system.revisions.cargo': correctionId,
            [receiptPath]: expect.objectContaining({
                summary: change.summary,
            }),
        }),
    );
    await expect(
        commitShipChange(actor, revisions, change, 'retry'),
    ).rejects.toThrow('no longer available');
    expect(update).toHaveBeenCalledTimes(1);
});
