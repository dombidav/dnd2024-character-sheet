import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Actor } from '@client/documents/_module.mjs';
import { MODULE_ID } from '../../../src/module-id.ts';

function collection<T extends { id: string }>() {
    const data = new Map<string, T>();
    return {
        get: (id: string) => data.get(id),
        has: (id: string) => data.has(id),
        add: (entry: T) => data.set(entry.id, entry),
        [Symbol.iterator]: () => data.values(),
    };
}

class FakeActor {
    readonly items = collection<FakeItem>();
    readonly update = vi.fn<(data: object, options: object) => Promise<void>>(
        async () => undefined,
    );
    readonly isToken = false;
    isOwner = true;
    ownership: Record<string, number> = { default: 0 };
    ownerId = 'player';
    token?: { baseActor: FakeActor };

    constructor(
        readonly id: string,
        readonly type: 'character' | 'group',
        readonly chestOf?: string,
    ) {}

    name = 'Test character';

    get uuid() {
        return `Actor.${this.id}`;
    }

    getFlag() {
        return this.chestOf;
    }
    // boolean-name-exempt: Test stub for Foundry's Actor permission API.
    testUserPermission(user: { id: string }) {
        return user.id === this.ownerId;
    }
}

class FakeItem {
    readonly isOwner = true;
    use = vi.fn();
    displayCard = vi.fn();

    constructor(
        readonly id: string,
        readonly name: string,
        readonly type: string,
        readonly actor: FakeActor,
        readonly system: object,
    ) {}

    getFlag() {
        return undefined;
    }
    toObject() {
        return {
            _id: this.id,
            name: this.name,
            type: this.type,
            system: { ...this.system },
        };
    }
}

describe('Paper inventory Chest', () => {
    let actors = collection<FakeActor>();
    const hooks = new Map<string, (...args: unknown[]) => void>();
    const modifyBatch = vi.fn<(operations: object[]) => Promise<void>>(
        async () => undefined,
    );
    const createDocuments = vi.fn(
        async ([data]: {
            name: string;
            ownership: Record<string, number>;
            flags: Record<string, { chestOf: string }>;
        }[]) => {
            const id = data!.flags[MODULE_ID]!.chestOf;
            const created = new FakeActor(`chest-${id}`, 'group', id);
            created.ownership = data!.ownership;
            created.name = data!.name;
            actors.add(created);
            hooks.get('createActor')?.(created);
            return [created];
        },
    );
    const warn = vi.fn();
    const error = vi.fn();
    const gameUser = { isActiveGM: true };

    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        actors = collection<FakeActor>();
        hooks.clear();
        gameUser.isActiveGM = true;
        vi.stubGlobal(
            'Actor',
            Object.assign(FakeActor, { implementation: { createDocuments } }),
        );
        vi.stubGlobal('Item', FakeItem);
        vi.stubGlobal('Hooks', {
            on: (key: string, fn: (...args: unknown[]) => void) =>
                hooks.set(key, fn),
        });
        vi.stubGlobal('CONST', {
            DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OWNER: 3 },
        });
        vi.stubGlobal('game', {
            actors,
            user: gameUser,
            users: [
                { id: 'player', isGM: false },
                { id: 'other', isGM: false },
            ],
        });
        vi.stubGlobal('ui', { notifications: { error, warn } });
        vi.stubGlobal('foundry', {
            documents: { modifyBatch },
            utils: {
                randomID: () => 'new-item',
                mergeObject: (
                    source: { system: Record<string, unknown> },
                    patch: Record<string, unknown>,
                ) => {
                    for (const [key, value] of Object.entries(patch)) {
                        if (key.startsWith('system.'))
                            source.system[key.slice(7)] = value;
                    }
                    return { ...source, _id: patch._id };
                },
            },
        });
    });

    const asActor = (actor: FakeActor) => actor as unknown as Actor;

    it('provisions exactly one private Chest by world character and synchronizes ownership', async () => {
        const pc = new FakeActor('first-pc', 'character');
        actors.add(pc);
        const { getInventoryChest, registerInventoryChests } =
            await import('../../../src/features/paper-sheet/paper-sheet-chest.ts');
        registerInventoryChests();
        hooks.get('createActor')!(pc);
        const chest = actors.get('chest-first-pc')!;
        expect(getInventoryChest(asActor(pc))).toBe(chest);
        expect(createDocuments).toHaveBeenCalledExactlyOnceWith([
            {
                type: 'group',
                name: 'Test character — Chest',
                ownership: { default: 0, player: 3 },
                flags: { [MODULE_ID]: { chestOf: 'first-pc' } },
            },
        ]);
        const tokenActor = new FakeActor('token-copy', 'character');
        tokenActor.token = { baseActor: pc };
        expect(getInventoryChest(asActor(tokenActor))).toBe(chest);
        pc.isOwner = false;
        expect(getInventoryChest(asActor(tokenActor))).toBeUndefined();
        pc.isOwner = true;
        pc.ownerId = 'other';
        await vi.waitFor(() => {
            hooks.get('updateActor')!(pc, { ownership: {} });
            expect(chest.update).toHaveBeenCalledWith(
                { ownership: { default: 0, other: 3 } },
                { diff: false, recursive: false },
            );
        });
        expect(createDocuments).toHaveBeenCalledTimes(1);
        expect(error).not.toHaveBeenCalled();
    });

    it('transfers nested containers in one batch and refuses a second shield on retrieval', async () => {
        const pc = new FakeActor('second-pc', 'character');
        const chest = new FakeActor('second-chest', 'group', pc.id);
        actors.add(pc);
        actors.add(chest);
        gameUser.isActiveGM = false;
        const { registerInventoryChests } =
            await import('../../../src/features/paper-sheet/paper-sheet-chest.ts');
        const { moveInventoryItem } =
            await import('../../../src/features/paper-sheet/paper-sheet-inventory.ts');
        registerInventoryChests();
        const shieldSubtype = { type: { value: 'shield' }, quantity: 1 };
        pc.items.add(
            new FakeItem('bag', 'Backpack', 'container', pc, {
                equipped: true,
                container: null,
            }),
        );
        pc.items.add(
            new FakeItem('shield-in-bag', 'Shield', 'equipment', pc, {
                ...shieldSubtype,
                equipped: true,
                attuned: true,
                container: 'bag',
            }),
        );
        await moveInventoryItem(asActor(pc), 'bag', 'chest');
        expect(modifyBatch).toHaveBeenCalledExactlyOnceWith([
            expect.objectContaining({
                action: 'create',
                parent: chest,
                keepId: true,
                data: [
                    expect.objectContaining({
                        _id: 'bag',
                        system: { equipped: false, container: null },
                    }),
                    expect.objectContaining({
                        _id: 'shield-in-bag',
                        system: {
                            ...shieldSubtype,
                            equipped: false,
                            attuned: false,
                            container: 'bag',
                        },
                    }),
                ],
            }),
            expect.objectContaining({
                action: 'delete',
                parent: pc,
                ids: ['shield-in-bag', 'bag'],
            }),
        ]);
        chest.items.add(
            new FakeItem(
                'other-shield',
                'Other Shield',
                'equipment',
                chest,
                shieldSubtype,
            ),
        );
        await moveInventoryItem(
            asActor(pc),
            'other-shield',
            'unpacked',
            undefined,
            asActor(chest),
        );
        expect(warn).toHaveBeenCalledExactlyOnceWith(
            'You can carry at most 1 shield.',
        );
        expect(modifyBatch).toHaveBeenCalledTimes(1);
        expect(error).not.toHaveBeenCalled();
    });

    it('splits a stack when moving it to Chest and uses exact native capacity for bags', async () => {
        const pc = new FakeActor('third-pc', 'character');
        const chest = new FakeActor('third-chest', 'group', pc.id);
        actors.add(pc);
        actors.add(chest);
        gameUser.isActiveGM = false;
        const { registerInventoryChests } =
            await import('../../../src/features/paper-sheet/paper-sheet-chest.ts');
        const { moveInventoryItem } =
            await import('../../../src/features/paper-sheet/paper-sheet-inventory.ts');
        registerInventoryChests();
        pc.items.add(
            new FakeItem('potions', 'Potions', 'consumable', pc, {
                equipped: true,
                quantity: 5,
                totalWeightIn: () => 0.15,
            }),
        );
        pc.items.add(
            new FakeItem('pouch', 'Pouch', 'container', pc, {
                capacity: { weight: { units: 'lb' } },
                contentsWeight: 5.96,
                computeCapacity: async () => ({
                    value: 6,
                    max: 6,
                    units: 'lb',
                }),
            }),
        );
        await moveInventoryItem(asActor(pc), 'potions', 'pouch', 2);
        expect(warn).toHaveBeenCalledExactlyOnceWith(
            'Pouch can hold at most 6 lb.',
        );
        expect(modifyBatch).not.toHaveBeenCalled();
        await moveInventoryItem(asActor(pc), 'potions', 'chest', 2);
        expect(modifyBatch).toHaveBeenCalledExactlyOnceWith([
            expect.objectContaining({
                action: 'create',
                parent: chest,
                data: [
                    expect.objectContaining({
                        _id: 'new-item',
                        system: expect.objectContaining({
                            equipped: false,
                            quantity: 2,
                        }),
                    }),
                ],
            }),
            expect.objectContaining({
                action: 'update',
                parent: pc,
                updates: [{ _id: 'potions', 'system.quantity': 3 }],
            }),
        ]);
    });
});
