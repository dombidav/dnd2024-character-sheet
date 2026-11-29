import { type Actor } from '@client/documents/_module.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { getInventoryChest } from './paper-sheet-chest.ts';
import {
    chestStorage,
    getInventoryItem,
    getInventoryTree,
    getOriginalContainerName,
    getStorageLocationId,
    getStorageLocations,
    moveInventoryItem,
} from './paper-sheet-inventory.ts';
import { type PaperInventoryItem } from './paper-sheet-inventory.types.js';
import { type PaperDialogHost } from './paper-sheet.types.js';

const newContainers = {
    backpack: { name: 'Backpack', weight: 5, capacity: 30 },
    pouch: { name: 'Pouch', weight: 1, capacity: 6 },
};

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

export async function handleInventoryDrop(actor: Actor, event: DragEvent) {
    if (!event.target || !('closest' in event.target)) return;
    const target = (event.target as Element).closest<HTMLElement>(
        '[data-paper-destination]',
    );
    if (target?.dataset.paperDestination) {
        const data =
            foundry.applications.ux.TextEditor.implementation.getDragEventData(
                event,
            );
        const uuid = data.uuid;
        const destination = target.dataset.paperDestination;
        if (data.type === 'Item' && typeof uuid === 'string') {
            const chest = getInventoryChest(actor);
            const source = uuid.startsWith(`${actor.uuid}.Item.`)
                ? actor
                : chest && uuid.startsWith(`${chest.uuid}.Item.`)
                  ? chest
                  : undefined;
            if (source) {
                const id = uuid.slice(source.uuid.length + 6);
                await moveInventoryItem(
                    actor,
                    id,
                    destination,
                    undefined,
                    source,
                );
                return 'handled';
            }
        }
        if (destination === chestStorage.id || destination.startsWith('chest:'))
            return 'handled';
    }
}

export function startInventoryDrag(actor: Actor, event: DragEvent) {
    if (!event.target || !('closest' in event.target)) return;
    const row = (event.target as Element).closest<HTMLElement>(
        '[data-item-id]',
    );
    const source =
        row?.dataset.paperStored === 'true' ? getInventoryChest(actor) : actor;
    const item = source && getInventoryItem(source, row?.dataset.itemId);
    if (item?.isOwner && event.dataTransfer) {
        event.dataTransfer.setData(
            'text/plain',
            JSON.stringify(item.toDragData()),
        );
        return 'started';
    }
}
