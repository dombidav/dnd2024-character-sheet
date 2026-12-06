import {
    canUndoShipChange,
    getRevertReceiptId,
    readReceipt,
    readUndo,
} from './ship-commit.ts';
import { getLogCorrections } from './ship-log-corrections.ts';
import { ask, field, text } from './ship-editor.ts';
import { type ShipApplication, type ShipChange } from './ship.types.js';

export function revertLogEntry(
    actor: foundry.documents.Actor,
    id: string,
): ShipChange {
    const receipt = readReceipt(actor, id);
    if (!receipt || readReceipt(actor, getRevertReceiptId(id)))
        throw new Error('This log entry is no longer available to revert.');
    const latest = readUndo(actor);
    const corrections =
        receipt.corrections ??
        (latest?.id === id ? getLogCorrections(latest) : []);
    const isAmmo =
        receipt.scope === 'combat' &&
        corrections.some(({ key }) => key === 'system.cargo');
    const scope = isAmmo ? 'cargo' : receipt.scope;
    return {
        scope,
        watched: [scope],
        isGmOnly: true,
        revertOf: id,
        summary: `Reverted ${receipt.summary}`,
        detail: isAmmo
            ? `Returned the ammunition to cargo. ${receipt.detail}`
            : receipt.detail,
        update: {},
    };
}

export async function reviewShipUndo(
    actor: foundry.documents.Actor,
    host: ShipApplication,
): Promise<ShipChange | null> {
    if (!game.user.isGM) return null;
    const undo = readUndo(actor);
    if (!undo || !canUndoShipChange(actor, undo))
        throw new Error('No current operation can be safely undone.');
    const show = (value: unknown) => {
        const display =
            typeof value === 'string' ? value : JSON.stringify(value);
        return display && display.length > 180
            ? `${display.slice(0, 177)}…`
            : (display ?? '—');
    };
    const preview = undo.changes
        .map(
            ({ key, before, after }) =>
                `${key.replace(/^system\./, '')}: ${show(after)} → ${show(before)}`,
        )
        .join('\n');
    const data = await ask(
        host,
        'Review undo',
        [field('reason', 'Reason', '', { isRequired: true })],
        `${undo.summary}\n${preview}\nPublished rolls and narrative consequences remain.`,
    );
    if (!data) return null;
    return {
        scope: undo.scope,
        watched: Object.keys(undo.revisions).filter(
            (key) => key !== 'note',
        ) as (keyof typeof undo.revisions)[],
        relatedScopes: undo.relatedScopes,
        isGmOnly: true,
        undoOf: undo.id,
        summary: `Reverted ${undo.summary}`,
        detail: text(data, 'reason', true),
        update: Object.fromEntries(
            undo.changes.map(({ key, before }) => [key, before]),
        ),
    };
}
