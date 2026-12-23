import {
    canUndoShipChange,
    getRevertReceiptId,
    readReceipt,
    readUndo,
    readUndoHistory,
    getUndoCorrections,
} from './ship-commit.ts';
import { ask, field, text } from './ship-editor.ts';
import { type ShipApplication, type ShipChange } from './ship.types.js';

export function revertLogEntry(
    actor: foundry.documents.Actor,
    id: string,
): ShipChange {
    const receipt = readReceipt(actor, id);
    if (!receipt || readReceipt(actor, getRevertReceiptId(id)))
        throw new Error('This log entry is no longer available to revert.');
    const entry = readUndoHistory(actor).find((row) => row.id === id);
    const corrections = entry ? getUndoCorrections(entry) : [];
    if (!corrections.length)
        throw new Error('This log entry has no reversible values.');
    const isAmmo =
        receipt.scope === 'combat' &&
        corrections.some(({ key }) => key === 'system.cargo');
    const scope = isAmmo ? 'cargo' : receipt.scope;
    const relatedScopes = isAmmo
        ? []
        : (entry?.relatedScopes ?? entry?.undo?.relatedScopes ?? []);
    return {
        scope,
        watched: isAmmo
            ? [scope]
            : (entry?.watched ??
              entry?.undo?.watched ?? [scope, ...relatedScopes]),
        relatedScopes,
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
    id?: string,
): Promise<ShipChange | null> {
    if (!game.user.isGM) return null;
    const undo = readUndo(actor, id);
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
        watched: undo.watched ?? [undo.scope, ...undo.relatedScopes],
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
