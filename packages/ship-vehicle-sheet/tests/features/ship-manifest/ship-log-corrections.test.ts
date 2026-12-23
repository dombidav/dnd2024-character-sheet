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
    readUndoHistory,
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
        data: {
            operators: {
                ForcedDeletion: class ForcedDeletion {},
                ForcedReplacement: class ForcedReplacement {},
            },
        },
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

it('reverts an added or removed row without replacing subsequent independent rows', () => {
    const old = { id: 'existing', name: 'Existing' };
    const added = { id: 'new', name: 'New' };
    const later = { id: 'later', name: 'Later' };
    const change = {
        ...shot,
        scope: 'crew' as const,
        relatedScopes: [],
        changes: [
            { key: 'system.officers', before: [old], after: [old, added] },
        ],
    };
    const corrections = getLogCorrections(change);
    expect(corrections).toHaveLength(1);
    expect(
        buildLogCorrectionUpdate(corrections, () => [old, added, later]),
    ).toEqual({ 'system.officers': [old, later] });
    expect(() =>
        buildLogCorrectionUpdate(corrections, () => [
            old,
            { ...added, name: 'Changed' },
        ]),
    ).toThrow('changed again');
    const removal = getLogCorrections({
        ...change,
        changes: [
            { key: 'system.officers', before: [old, added], after: [old] },
        ],
    });
    expect(buildLogCorrectionUpdate(removal, () => [old, later])).toEqual({
        'system.officers': [old, added, later],
    });
    expect(() =>
        buildLogCorrectionUpdate(removal, () => [old, added, later]),
    ).toThrow('changed again');
});

it('migrates only the ten latest log entries and recovers the legacy latest undo', () => {
    const receipts = Object.fromEntries(
        Array.from({ length: 11 }, (_, i) => [
            `receipt-${i}`,
            {
                id: `receipt-${i}`,
                at: i,
                corrections: [{ key: 'name', before: 'Old', after: 'New' }],
            },
        ]),
    );
    const undo = { ...shot, id: 'receipt-10' };
    const actor = {
        getFlag: (_module: string, key: string) =>
            key === 'log' ? receipts : [undo],
    } as unknown as foundry.documents.Actor;
    const history = readUndoHistory(actor);
    expect(history).toHaveLength(10);
    expect(history[0]?.undo).toEqual(undo);
    expect(history.at(-1)?.id).toBe('receipt-1');
});

it('stores a compact row correction and expires only the oldest undo on the eleventh log entry', async () => {
    class ForcedDeletion {}
    vi.stubGlobal('game', { user: { isGM: true, name: 'GM' } });
    const old = { id: 'existing', name: 'Existing' };
    const added = { id: 'new', name: 'New' };
    const system = { revisions, recent: [], officers: [old] };
    vi.stubGlobal('foundry', {
        data: { operators: { ForcedDeletion } },
        utils: {
            getProperty: () => system.officers,
            deepClone: structuredClone,
        },
    });
    const entries = Object.fromEntries(
        Array.from({ length: 10 }, (_, at) => [
            `old-${at}`,
            { id: `old-${at}`, at },
        ]),
    );
    const update = vi.fn<
        (changes: Record<string, unknown>) => Promise<foundry.documents.Actor>
    >(async () => actor);
    const actor = {
        isOwner: true,
        type: SHIP_SUBTYPE,
        system,
        _source: { system },
        getFlag: (_module: string, key: string) =>
            key === 'undo' ? { entries } : undefined,
        update,
    } as unknown as foundry.documents.Actor;
    await commitShipChange(
        actor,
        revisions,
        {
            scope: 'crew',
            watched: ['crew'],
            summary: 'Added New',
            detail: '',
            update: { 'system.officers': [old, added] },
        },
        'new',
    );
    expect(update).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
            [`flags.${MODULE_ID}.undo.entries.old-0`]:
                expect.any(ForcedDeletion),
            [`flags.${MODULE_ID}.undo.entries.new`]: expect.objectContaining({
                id: 'new',
                corrections: [
                    {
                        key: 'system.officers',
                        rowId: 'new',
                        rowBefore: null,
                        rowAfter: added,
                        index: 1,
                    },
                ],
            }),
            [`flags.${MODULE_ID}.log.new`]: expect.objectContaining({
                id: 'new',
            }),
        }),
    );
    const changes = update.mock.calls[0]?.[0] ?? {};
    expect(Object.hasOwn(changes, `flags.${MODULE_ID}.log.old-0`)).toBe(false);
    expect(
        Object.keys(changes).filter((key) =>
            key.startsWith(`flags.${MODULE_ID}.undo.entries.`),
        ),
    ).toHaveLength(2);
});
