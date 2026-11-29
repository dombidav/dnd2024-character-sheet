import { type Actor } from '@client/documents/_module.mjs';
import { type DocumentOwnershipNumber } from '@common/constants.mjs';
import { MODULE_ID } from '../../module-id.ts';

const chestIds = new Map<string, string>();
const provisioning = new Set<string>();
const pendingSync = new Set<string>();
const listeners = new Map<string, Set<() => void>>();
const changes = new Set<string>();

function getCharacterId(actor: Actor) {
    return actor.token?.baseActor?.id ?? actor.id;
}

function getChestOwnerId(actor: Actor | null | undefined) {
    if (actor?.type !== 'group') return;
    const id: unknown = actor.getFlag(MODULE_ID, 'chestOf');
    if (typeof id === 'string') return id;
}

export function getInventoryChest(actor: Actor): Actor | undefined {
    const characterId = getCharacterId(actor);
    if (
        !actor.isOwner ||
        !characterId ||
        !game.actors?.get(characterId)?.isOwner
    )
        return;
    const id = chestIds.get(characterId);
    const chest = id ? game.actors.get(id) : undefined;
    if (chest?.isOwner && getChestOwnerId(chest) === characterId) return chest;
}

export function subscribeToChest(actor: Actor, refresh: () => void) {
    const id = getCharacterId(actor);
    if (!id) return;
    const callbacks = listeners.get(id) ?? new Set();
    listeners.set(id, callbacks);
    callbacks.add(refresh);
    return () => {
        callbacks.delete(refresh);
        if (!callbacks.size) listeners.delete(id);
    };
}

function notifyChange(id: string) {
    if (!listeners.has(id)) return;
    if (!changes.size)
        queueMicrotask(() => {
            for (const characterId of changes) {
                for (const refresh of listeners.get(characterId) ?? [])
                    refresh();
            }
            changes.clear();
        });
    changes.add(id);
}

function indexChest(actor: Actor) {
    const id = getChestOwnerId(actor);
    if (id && actor.id) {
        chestIds.set(id, actor.id);
        notifyChange(id);
    }
    return id;
}

function getChestOwnership(actor: Actor) {
    const { NONE, OWNER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const ownership: Record<string, DocumentOwnershipNumber> = {
        default: NONE,
    };
    for (const user of game.users ?? []) {
        if (user.id && !user.isGM && actor.testUserPermission(user, 'OWNER'))
            ownership[user.id] = OWNER;
    }
    return ownership;
}

async function ensureChest(actor: Actor) {
    const id = actor.id;
    if (
        !game.user.isActiveGM ||
        actor.type !== 'character' ||
        actor.isToken ||
        !id ||
        !game.actors?.has(id)
    )
        return;
    if (provisioning.has(id)) {
        pendingSync.add(id);
        return;
    }
    provisioning.add(id);
    try {
        const current = chestIds.get(id);
        const chest = current ? game.actors.get(current) : undefined;
        const name = `${actor.name ?? 'Character'} — Chest`;
        const ownership = getChestOwnership(actor);
        if (chest && getChestOwnerId(chest) === id) {
            const update: Record<string, unknown> = {};
            if (chest.name !== name) update.name = name;
            const entries = Object.entries(ownership);
            if (
                entries.length !== Object.keys(chest.ownership).length ||
                entries.some(([key, value]) => chest.ownership[key] !== value)
            ) {
                update.ownership = ownership;
            }
            if (Object.keys(update).length) {
                // Foundry validates ownership as a complete mapping and must drop former owners.
                await chest.update(update, { diff: false, recursive: false });
            }
            return;
        }
        const [created] = await globalThis.Actor.implementation.createDocuments(
            [
                {
                    name,
                    type: 'group',
                    ownership,
                    flags: { [MODULE_ID]: { chestOf: id } },
                },
            ],
        );
        if (created) indexChest(created);
    } catch (error) {
        ui.notifications.error(
            `Could not prepare ${actor.name ?? 'character'}'s Chest: ${error instanceof Error ? error.message : String(error)}`,
        );
    } finally {
        provisioning.delete(id);
        if (pendingSync.delete(id)) void ensureChest(actor);
    }
}

export function registerInventoryChests(): void {
    const populate = () => {
        if (!game.user.isActiveGM) return;
        for (const actor of game.actors ?? []) {
            if (actor.type === 'character') void ensureChest(actor);
        }
    };
    for (const actor of game.actors ?? []) indexChest(actor);
    Hooks.on('createActor', (actor) => {
        if (!(actor instanceof globalThis.Actor)) return;
        if (!indexChest(actor) && actor.type === 'character')
            void ensureChest(actor);
    });
    Hooks.on('updateActor', (actor, changed) => {
        if (
            !(actor instanceof globalThis.Actor) ||
            !changed ||
            typeof changed !== 'object'
        )
            return;
        if (
            !indexChest(actor) &&
            actor.type === 'character' &&
            ('ownership' in changed || 'name' in changed)
        )
            void ensureChest(actor);
    });
    Hooks.on('deleteActor', (actor) => {
        if (!(actor instanceof globalThis.Actor)) return;
        const id = getChestOwnerId(actor);
        if (!id || chestIds.get(id) !== actor.id) return;
        chestIds.delete(id);
        notifyChange(id);
        const character = game.actors?.get(id);
        if (character) void ensureChest(character);
    });
    Hooks.on('userConnected', (user) => {
        if (user instanceof User && user.isGM) populate();
    });
    const onItemChange = (item: unknown) => {
        if (!(item instanceof Item)) return;
        const id = getChestOwnerId(item.actor);
        if (id) notifyChange(id);
    };
    Hooks.on('createItem', onItemChange);
    Hooks.on('updateItem', onItemChange);
    Hooks.on('deleteItem', onItemChange);
    populate();
}
