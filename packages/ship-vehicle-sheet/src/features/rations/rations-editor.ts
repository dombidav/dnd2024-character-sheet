import { waitForShipDialog } from '../ship-manifest/ship-dialog.ts';
import {
    ask,
    confirmLoadChange,
    decimal,
    field,
    integer,
    quantityAt,
    snapshotShip,
    text,
} from '../ship-manifest/ship-editor.ts';
import {
    formatKg,
    loadScopes,
    loadTotals,
} from '../ship-manifest/ship-state.ts';
import {
    type ShipApplication,
    type ShipChange,
} from '../ship-manifest/ship.types.js';
import {
    applyRationMeals,
    getRationDay,
    planRationMeals,
} from './rations-state.ts';

export async function addShipFood(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    cargoId?: string,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const legacy = cargoId
        ? ship.cargo.find(
              (entry) => entry.id === cargoId && entry.category === 'Food',
          )
        : undefined;
    if (cargoId && !legacy)
        throw new Error('This food cargo is no longer available.');
    const legacyKg = legacy ? legacy.quantity * legacy.kgPerUnit : 0;
    const fields = [
        field('name', 'Food', legacy?.name ?? '', { isRequired: true }),
        integer('portions', 'Portions', 1, 1),
        ...(legacy ? [] : [decimal('kg', 'Mass per portion (kg)', 0.91)]),
        integer('shelfLife', 'Shelf life in days (0 for shelf-stable)', 0),
        decimal('costGp', 'Recorded purchase cost (gp)', 0),
    ];
    const data = await ask(
        host,
        legacy ? 'Record food cargo as rations' : 'Add food',
        fields,
        legacy
            ? `The existing ${formatKg(legacyKg)} kg will move to Rations.`
            : undefined,
    );
    if (!data) return null;
    const stockedDay = getRationDay();
    const portions = quantityAt(data, fields, 'portions');
    const shelfLife = quantityAt(data, fields, 'shelfLife');
    const batch = {
        id: foundry.utils.randomID(),
        name: text(data, 'name', true),
        portions,
        kgPerPortion: legacy
            ? legacyKg / portions
            : quantityAt(data, fields, 'kg'),
        stockedDay,
        expiresDay: shelfLife ? stockedDay + shelfLife : null,
        costGp: quantityAt(data, fields, 'costGp'),
    };
    const rations = [...ship.rations, batch];
    let detail = [
        `${portions} portions · ${formatKg(batch.kgPerPortion)} kg per portion`,
        shelfLife ? `Shelf life ${shelfLife} days` : 'Shelf-stable',
        batch.costGp ? `Recorded cost ${formatKg(batch.costGp)} gp` : '',
        legacy
            ? `From cargo: ${legacy.name} (${legacy.quantity} ${legacy.unit})`
            : '',
        legacy?.note,
    ]
        .filter(Boolean)
        .join(' · ');
    const update: Record<string, unknown> = {
        'system.rations': rations,
        'system.rationSettledDay': ship.rationSettledDay ?? stockedDay,
    };
    if (legacy)
        update['system.cargo'] = ship.cargo.filter(
            ({ id }) => id !== legacy.id,
        );
    else {
        const confirmed = await confirmLoadChange(
            host,
            ship,
            { ...ship, rations },
            detail,
        );
        if (confirmed === null) return null;
        detail = confirmed;
    }
    return {
        scope: 'rations',
        watched: loadScopes,
        summary: `${legacy ? 'Converted' : 'Added'} ${batch.name}`,
        detail,
        update,
    };
}

export async function adjustShipFood(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    batchId: string,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const index = ship.rations.findIndex(({ id }) => id === batchId);
    const batch = ship.rations[index];
    if (!batch) throw new Error('This batch is no longer available.');
    const fields = [
        integer(
            'change',
            'Portion change (+ add, − remove)',
            0,
            -batch.portions,
        ),
        field('reason', 'Reason', '', { isRequired: true }),
    ];
    const data = await ask(
        host,
        `Adjust stock · ${batch.name}`,
        fields,
        `${batch.portions} portions aboard.`,
    );
    if (!data) return null;
    const delta = quantityAt(data, fields, 'change');
    if (!delta) return null;
    const rations = ship.rations.slice();
    if (delta > 0) {
        const day = getRationDay();
        if (batch.expiresDay !== null && batch.expiresDay <= day)
            throw new Error(
                'Add fresh food as a new batch with its own shelf life.',
            );
        // The extra portions inherit the existing expiry but cannot feed past days.
        rations.push({
            ...batch,
            id: foundry.utils.randomID(),
            portions: delta,
            stockedDay: day,
            costGp: 0,
        });
    } else if (batch.portions + delta === 0) rations.splice(index, 1);
    else rations[index] = { ...batch, portions: batch.portions + delta };
    const detail = await confirmLoadChange(
        host,
        ship,
        { ...ship, rations },
        `${delta > 0 ? '+' : ''}${delta} portions · ${text(data, 'reason', true)}`,
    );
    return detail === null
        ? null
        : {
              scope: 'rations',
              watched: loadScopes,
              summary: `Adjusted ${batch.name}`,
              detail,
              update: { 'system.rations': rations },
          };
}

export async function settleShipRations(
    actor: foundry.documents.Actor,
    host: ShipApplication,
): Promise<ShipChange | null> {
    if (!game.user.isGM) return null;
    const ship = snapshotShip(actor);
    const day = getRationDay();
    const since = ship.rationSettledDay;
    if (since !== null && day <= since) return null;
    const load = loadTotals(ship);
    const meals = planRationMeals(ship.rations, since ?? day, day, load.aboard);
    const next = applyRationMeals(ship.rations, meals.usage);
    const details =
        since === null
            ? 'Start tracking meals from the current world day.'
            : `${meals.days} elapsed days · ${load.aboard} aboard · ${meals.eaten} of ${meals.needed} portions served${meals.missing ? ` · ${meals.missing} portions short` : ''}`;
    const doc = host.element.ownerDocument;
    const content = doc.createElement('div');
    const paragraph = doc.createElement('p');
    paragraph.textContent = details;
    content.append(paragraph);
    if (since !== null) {
        const weight = doc.createElement('p');
        weight.textContent = `Ship load: ${formatKg(load.total)} → ${formatKg(load.total - meals.removedKg)} kg`;
        content.append(weight);
        const expired = next.reduce(
            (sum, batch) =>
                sum +
                (batch.expiresDay !== null &&
                batch.expiresDay > since &&
                batch.expiresDay <= day
                    ? batch.portions
                    : 0),
            0,
        );
        if (expired) {
            const loss = doc.createElement('p');
            loss.textContent = `${expired} portions expired during this period and remain aboard.`;
            content.append(loss);
        }
        if (meals.usage.length) {
            const list = doc.createElement('ul');
            for (const { batch, portions } of meals.usage) {
                const item = doc.createElement('li');
                item.textContent = `${batch.name} · ${portions} portions`;
                list.append(item);
            }
            content.append(list);
        }
    }
    const choice = await waitForShipDialog(host, {
        window: {
            title:
                since === null
                    ? 'Start ration tracking'
                    : 'Settle elapsed days',
        },
        position: { width: 430 },
        content: content.outerHTML,
        modal: true,
        buttons: [
            {
                action: 'settle',
                label: since === null ? 'Start tracking' : 'Settle days',
            },
            { action: 'cancel', label: 'Cancel', default: true },
        ],
    });
    if (choice !== 'settle') return null;
    if (getRationDay() !== day)
        throw new Error(
            'The world day changed. Reopen the preview for current totals.',
        );
    return {
        scope: 'rations',
        watched: loadScopes,
        isGmOnly: true,
        summary: since === null ? 'Started ration tracking' : 'Settled rations',
        detail: meals.removedKg
            ? `${details} · ${formatKg(meals.removedKg)} kg consumed`
            : details,
        update: {
            'system.rationSettledDay': day,
            ...(meals.usage.length ? { 'system.rations': next } : {}),
        },
    };
}
