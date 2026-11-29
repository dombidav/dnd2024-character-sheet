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
import { type PaperDialogHost } from './paper-sheet.types.js';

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

const newContainers = {
    backpack: { name: 'Backpack', weight: 5, capacity: 30 },
    pouch: { name: 'Pouch', weight: 1, capacity: 6 },
};

const pendingMoves = new WeakSet<Actor>();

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
        if (count) {
            if (oldPath.includes(container)) continue;
            added = quantity;
            for (const node of tree.slice(1))
                added += node.item.system.quantity ?? 1;
        } else {
            const units = container.system.capacity?.weight?.units;
            if (!units || !bearing.has(container) || oldBearing.has(container))
                continue;
            const total = await item.system.totalWeightIn?.(units);
            added = ((total ?? 0) * quantity) / (item.system.quantity || 1);
        }
        if (capacity.value + added > capacity.max + 1e-8)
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
    if (!actor.isOwner || pendingMoves.has(actor)) return;
    const chest = getInventoryChest(actor);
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
    pendingMoves.add(actor);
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
        pendingMoves.delete(actor);
    }
}

export async function openMoveDialog(
    host: PaperDialogHost,
    actor: Actor,
    item: PaperInventoryItem,
) {
    const source = item.actor ?? actor;
    const itemStorageId = source === actor ? item.id : `chest:${item.id}`;
    const current = getStorageLocationId(item, source, source !== actor);
    const { escapeHTML } = foundry.utils;
    const choices = (
        await getStorageLocations(actor, getInventoryChest(actor))
    ).filter(
        (location) => location.id !== current && location.id !== itemStorageId,
    );
    const total = item.system.quantity ?? 1;
    await host._renderChild(
        new foundry.applications.api.DialogV2({
            window: { title: `Move ${escapeHTML(item.name)}` },
            content: `<div class="form-group"><label for="paper-move-destination">Move to</label><div class="form-fields"><select id="paper-move-destination" name="destination">${choices.map((location) => `<option value="${location.id}">${escapeHTML(location.name)}</option>`).join('')}</select></div></div>${total > 1 ? `<div class="form-group"><label for="paper-move-quantity">Quantity</label><div class="form-fields"><input id="paper-move-quantity" type="number" name="quantity" value="${total}" min="1" max="${total}" required></div></div>` : ''}`,
            buttons: [
                {
                    action: 'move',
                    label: 'Move',
                    default: true,
                    callback: async (
                        _event: Event,
                        button: HTMLButtonElement,
                    ) => {
                        if (!button.form) return;
                        const fields = new FormData(button.form);
                        const destination = fields.get('destination');
                        const amount = fields.get('quantity');
                        if (typeof destination === 'string')
                            await moveInventoryItem(
                                actor,
                                item.id,
                                destination,
                                amount === null ? total : Number(amount),
                                source,
                            );
                    },
                },
                { action: 'cancel', label: 'Cancel' },
            ],
        }),
    );
}

export async function addInventoryContainer(
    host: PaperDialogHost,
    actor: Actor,
) {
    if (!actor.isOwner) return;
    await host._renderChild(
        new foundry.applications.api.DialogV2({
            window: { title: 'Add container' },
            content: '<p>Choose a container to add to Unpacked gear.</p>',
            buttons: [
                ...Object.entries(newContainers).map(([kind, data]) => ({
                    action: kind,
                    label: data.name,
                    callback: async () => {
                        await actor.createEmbeddedDocuments('Item', [
                            {
                                name: data.name,
                                type: 'container',
                                system: {
                                    weight: { value: data.weight, units: 'lb' },
                                    capacity: {
                                        weight: {
                                            value: data.capacity,
                                            units: 'lb',
                                        },
                                    },
                                    equipped: false,
                                },
                            },
                        ]);
                    },
                })),
                { action: 'cancel', label: 'Cancel' },
            ],
        }),
    );
}

export async function renameInventoryContainer(
    host: PaperDialogHost,
    item: PaperInventoryItem,
) {
    if (!item.isOwner || item.type !== 'container') return;
    const original = getOriginalContainerName(item) ?? item.name;
    await host._renderChild(
        new foundry.applications.api.DialogV2({
            window: { title: 'Rename container' },
            content: `<div class="form-group"><label for="paper-container-name">Container name</label><div class="form-fields"><input id="paper-container-name" name="name" value="${foundry.utils.escapeHTML(item.name)}" maxlength="100" required></div></div>`,
            buttons: [
                {
                    action: 'rename',
                    label: 'Save name',
                    default: true,
                    callback: async (
                        _event: Event,
                        button: HTMLButtonElement,
                    ) => {
                        const field =
                            button.form &&
                            new FormData(button.form).get('name');
                        const name =
                            typeof field === 'string' ? field.trim() : '';
                        if (name && name !== item.name)
                            await item.update({
                                name,
                                [`flags.${MODULE_ID}.containerOriginalName`]:
                                    original,
                            });
                    },
                },
                { action: 'cancel', label: 'Cancel' },
            ],
        }),
    );
}

export async function removeInventoryContainer(
    host: PaperDialogHost,
    item: PaperInventoryItem,
) {
    if (!item.isOwner || item.type !== 'container') return;
    if (getInventoryTree(item).length !== 1) {
        ui.notifications.warn(
            'Move the contents out before removing this container.',
        );
        return;
    }
    await host._renderChild(
        new foundry.applications.api.DialogV2({
            window: { title: 'Remove container' },
            content: `<p>Remove ${foundry.utils.escapeHTML(item.name)}?</p>`,
            buttons: [
                {
                    action: 'remove',
                    label: 'Remove',
                    callback: async () => {
                        if (getInventoryTree(item).length === 1)
                            await item.delete();
                    },
                },
                { action: 'cancel', label: 'Cancel', default: true },
            ],
        }),
    );
}
