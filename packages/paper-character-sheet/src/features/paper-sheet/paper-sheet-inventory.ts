import { type Actor } from '@client/documents/_module.mjs';
import { type BaseItem } from '@common/documents/_module.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { getInventoryChest } from './paper-sheet-chest.ts';
import { isPaperItem } from './paper-sheet-data.ts';
import {
    type PaperInventoryItem,
    type PaperReadySlot,
    type PaperStorageLocation,
} from './paper-sheet-inventory.types.js';
import {
    checkReadySlots,
    getContainerKind,
    getReadySlot,
    isShield,
} from './paper-sheet-loadout.ts';

export const carriedGear: PaperStorageLocation = {
    id: 'carried',
    name: 'Carried gear',
};
export const unpackedGear: PaperStorageLocation = {
    id: 'unpacked',
    name: 'Unpacked gear',
};
export const chestStorage: PaperStorageLocation = {
    id: 'chest',
    name: 'Chest',
    capacity: 'Off-character',
};

const inventoryTypes = new Set([
    'weapon',
    'equipment',
    'consumable',
    'tool',
    'loot',
    'container',
]);

const pendingMoves = new Set<string>();

export function isInventoryItem(
    item: BaseItem<Actor>,
): item is PaperInventoryItem {
    return (
        inventoryTypes.has(item.type) &&
        item instanceof Item &&
        isPaperItem(item)
    );
}

export function getInventoryItem(actor: Actor, id: string | undefined) {
    const item = id && actor.items.get(id);
    if (item && isInventoryItem(item)) return item;
}

export function isReadied(item: PaperInventoryItem): boolean {
    return item.system.equipped ?? item.getFlag(MODULE_ID, 'readied') === true;
}

export function getInventoryLocation(
    item: PaperInventoryItem,
    actor: Actor,
): string {
    const container = getInventoryItem(
        actor,
        item.system.container ?? undefined,
    );
    if (container?.type === 'container') return container.id;
    return isReadied(item) ? carriedGear.id : unpackedGear.id;
}

export function getOriginalContainerName(item: PaperInventoryItem) {
    const original: unknown = item.getFlag(MODULE_ID, 'containerOriginalName');
    return typeof original === 'string' && original !== item.name
        ? original
        : undefined;
}

export function getStorageLocationId(
    item: PaperInventoryItem,
    actor: Actor,
    isStored: boolean,
) {
    const id = getInventoryLocation(item, actor);
    if (!isStored) return id;
    return id === carriedGear.id || id === unpackedGear.id
        ? chestStorage.id
        : `chest:${id}`;
}

export async function getStorageLocations(
    actor: Actor,
    chest?: Actor,
): Promise<PaperStorageLocation[]> {
    const containers = [];
    for (const source of chest ? [actor, chest] : [actor]) {
        for (const item of source.items) {
            if (item.type !== 'container' || !isInventoryItem(item)) continue;
            containers.push({ item, isStored: source === chest });
        }
    }
    return [
        carriedGear,
        unpackedGear,
        ...(chest ? [chestStorage] : []),
        ...(await Promise.all(
            containers.map(async ({ item, isStored }) => {
                const capacity = await item.system.computeCapacity?.();
                return {
                    id: isStored ? `chest:${item.id}` : item.id,
                    name: item.name ?? 'Container',
                    originalName: getOriginalContainerName(item),
                    capacity:
                        capacity && !capacity.hidden
                            ? Number.isFinite(capacity.max)
                                ? `${capacity.value} / ${capacity.max} ${capacity.units ?? ''}`.trim()
                                : 'No capacity limit'
                            : undefined,
                    item,
                };
            }),
        )),
    ];
}

function getContainerPath(actor: Actor, id: string | null | undefined) {
    const path: PaperInventoryItem[] = [];
    const seen = new Set<string>();
    while (id && !seen.has(id)) {
        const item = getInventoryItem(actor, id);
        if (item?.type !== 'container') break;
        path.push(item);
        seen.add(id);
        id = item.system.container;
    }
    return path;
}

export function getInventoryTree(item: PaperInventoryItem) {
    const actor = item.actor;
    const tree = [{ item, depth: 0 }];
    if (!actor || item.type !== 'container') return tree;
    const byParent = new Map<string, PaperInventoryItem[]>();
    for (const other of actor.items) {
        if (!isInventoryItem(other) || !other.system.container) continue;
        const children = byParent.get(other.system.container);
        if (children) children.push(other);
        else byParent.set(other.system.container, [other]);
    }
    const seen = new Set([item.id]);
    for (const node of tree) {
        for (const child of byParent.get(node.item.id) ?? []) {
            if (seen.has(child.id)) continue;
            seen.add(child.id);
            tree.push({ item: child, depth: node.depth + 1 });
        }
    }
    return tree;
}

function getWeightBearingPath(path: PaperInventoryItem[]) {
    const weightless = path.findIndex((item) =>
        item.system.properties?.has('weightlessContents'),
    );
    return weightless < 0 ? path : path.slice(0, weightless + 1);
}

export async function checkContainerMove(
    item: PaperInventoryItem,
    actor: Actor,
    destination: string,
    quantity: number,
    tree = getInventoryTree(item),
) {
    const path = getContainerPath(actor, destination);
    if (
        item.actor === actor &&
        path.some((container) => container.id === item.id)
    )
        return 'A container cannot be moved into itself or one of its contents.';
    if (
        getContainerKind(item) === 'holding' &&
        (!path[0] || getContainerKind(path[0]) !== 'backpack')
    )
        return 'A Bag of Holding must be stored inside a backpack.';
    if (
        path.some((container) => getContainerKind(container) === 'holding') &&
        tree.some((node) => getContainerKind(node.item) === 'holding')
    )
        return 'A Bag of Holding cannot be placed inside another Bag of Holding.';
    // D&D 5e PhysicalItemTemplate.MAX_DEPTH applies to every item in the subtree.
    if (path.length + tree[tree.length - 1]!.depth > 5)
        return 'D&D allows at most five levels of nested containers.';
    const oldPath =
        item.actor === actor
            ? getContainerPath(actor, item.system.container)
            : [];
    const bearing = new Set(getWeightBearingPath(path));
    const oldBearing = new Set(getWeightBearingPath(oldPath));
    for (const container of path) {
        const capacity = await container.system.computeCapacity?.();
        if (!capacity || !Number.isFinite(capacity.max)) continue;
        const count = container.system.capacity?.count;
        let added: number;
        let occupied: number;
        if (count) {
            if (oldPath.includes(container)) continue;
            occupied = (await container.system.contentsCount) ?? capacity.value;
            added = quantity;
            for (const node of tree.slice(1))
                added += node.item.system.quantity ?? 1;
        } else {
            const units = container.system.capacity?.weight?.units;
            if (!units || !bearing.has(container) || oldBearing.has(container))
                continue;
            const total = await item.system.totalWeightIn?.(units);
            added = ((total ?? 0) * quantity) / (item.system.quantity || 1);
            occupied =
                (await container.system.contentsWeight) ?? capacity.value;
        }
        if (occupied + added > capacity.max + 1e-8)
            return `${container.name} can hold at most ${capacity.max} ${capacity.units ?? ''}.`;
    }
}

export function checkCharacterLoadout(
    actor: Actor,
    item: PaperInventoryItem,
    destination: string,
    quantity: number,
    tree = getInventoryTree(item),
) {
    const slot =
        destination === carriedGear.id ? getReadySlot(item) : undefined;
    const incomingShields =
        item.actor === actor
            ? 0
            : tree.reduce(
                  (count, node) =>
                      count +
                      (isShield(node.item)
                          ? node.depth === 0
                              ? quantity
                              : (node.item.system.quantity ?? 1)
                          : 0),
                  0,
              );
    const shouldCheckShields =
        incomingShields > 0 || (slot === 'one-handed' && isShield(item));
    if (!slot && !shouldCheckShields) return;
    const counts = new Map<PaperReadySlot, number>();
    let shields = incomingShields;
    for (const other of actor.items) {
        if (!isInventoryItem(other)) continue;
        const amount = other.system.quantity ?? 1;
        if (shouldCheckShields && isShield(other)) shields += amount;
        if (
            !slot ||
            (other.system.container &&
                actor.items.has(other.system.container)) ||
            !isReadied(other)
        )
            continue;
        const group = getReadySlot(other);
        if (group) counts.set(group, (counts.get(group) ?? 0) + amount);
    }
    if (shields > 1) return 'You can carry at most 1 shield.';
    if (slot) return checkReadySlots(counts, slot, quantity);
}

export function getPlacementUpdate(
    item: PaperInventoryItem,
    containerId: string | null,
    shouldEquip: boolean,
) {
    return {
        'system.container': containerId,
        ...(typeof item.system.equipped === 'boolean'
            ? { 'system.equipped': shouldEquip }
            : { [`flags.${MODULE_ID}.readied`]: shouldEquip }),
    };
}

export async function moveInventoryItem(
    actor: Actor,
    id: string,
    destination: string,
    amount?: number,
    source = actor,
) {
    if (!actor.isOwner) return;
    const chest = getInventoryChest(actor);
    const lockId = chest?.uuid ?? actor.uuid;
    if (pendingMoves.has(lockId)) return;
    if (source !== actor && source !== chest) return;
    const isGoingToChest =
        destination === chestStorage.id || destination.startsWith('chest:');
    if (isGoingToChest && !chest) return;
    const receivingActor = isGoingToChest && chest ? chest : actor;
    const item = getInventoryItem(source, id);
    if (
        !item?.isOwner ||
        getStorageLocationId(item, source, source !== actor) === destination
    )
        return;
    const targetId = destination.startsWith('chest:')
        ? destination.slice(6)
        : destination;
    const container = getInventoryItem(receivingActor, targetId);
    if (
        container?.type !== 'container' &&
        destination !== carriedGear.id &&
        destination !== unpackedGear.id &&
        destination !== chestStorage.id
    )
        return;
    const total = item.system.quantity ?? 1;
    const quantity = amount ?? total;
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > total)
        return;
    const shouldEquip = destination === carriedGear.id;
    const tree = getInventoryTree(item);
    pendingMoves.add(lockId);
    try {
        const issue =
            (isGoingToChest
                ? undefined
                : checkCharacterLoadout(
                      actor,
                      item,
                      targetId,
                      quantity,
                      tree,
                  )) ??
            (await checkContainerMove(
                item,
                receivingActor,
                targetId,
                quantity,
                tree,
            ));
        if (issue) {
            ui.notifications.warn(issue);
            return;
        }
        const placement = getPlacementUpdate(
            item,
            container?.id ?? null,
            shouldEquip,
        );
        if (source !== receivingActor) {
            const ids = new Map<string, string>();
            for (const { item: entry } of tree) {
                ids.set(
                    entry.id,
                    quantity < total || receivingActor.items.has(entry.id)
                        ? foundry.utils.randomID()
                        : entry.id,
                );
            }
            const data = tree.map(({ item: entry, depth }) => {
                const update =
                    depth === 0
                        ? {
                              ...placement,
                              ...(quantity < total
                                  ? { 'system.quantity': quantity }
                                  : {}),
                          }
                        : getPlacementUpdate(
                              entry,
                              ids.get(entry.system.container ?? '') ?? null,
                              false,
                          );
                if ('attuned' in entry.system)
                    Object.assign(update, { 'system.attuned': false });
                return foundry.utils.mergeObject(entry.toObject(), {
                    ...update,
                    _id: ids.get(entry.id),
                });
            });
            const remove =
                quantity < total
                    ? {
                          action: 'update' as const,
                          documentName: 'Item',
                          parent: source,
                          updates: [
                              { _id: id, 'system.quantity': total - quantity },
                          ],
                      }
                    : {
                          action: 'delete' as const,
                          documentName: 'Item',
                          parent: source,
                          ids: tree.map((node) => node.item.id).reverse(),
                      };
            await foundry.documents.modifyBatch([
                {
                    action: 'create',
                    documentName: 'Item',
                    parent: receivingActor,
                    data,
                    keepId: true,
                },
                remove,
            ]);
        } else if (quantity < total) {
            const data = foundry.utils.mergeObject(item.toObject(), {
                ...placement,
                'system.quantity': quantity,
            });
            await foundry.documents.modifyBatch([
                {
                    action: 'update',
                    documentName: 'Item',
                    parent: source,
                    updates: [{ _id: id, 'system.quantity': total - quantity }],
                },
                {
                    action: 'create',
                    documentName: 'Item',
                    parent: source,
                    data: [data],
                },
            ]);
        } else {
            const updates = [{ _id: id, ...placement }];
            for (const { item: child } of tree.slice(1)) {
                if (!isReadied(child)) continue;
                updates.push({
                    _id: child.id,
                    ...getPlacementUpdate(
                        child,
                        child.system.container ?? null,
                        false,
                    ),
                });
            }
            await source.updateEmbeddedDocuments('Item', updates);
        }
    } catch (error) {
        ui.notifications.error(
            error instanceof Error ? error.message : 'Could not move the item.',
        );
    } finally {
        pendingMoves.delete(lockId);
    }
}
