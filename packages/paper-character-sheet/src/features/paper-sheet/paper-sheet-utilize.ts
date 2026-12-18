import { type PaperActivity } from './paper-sheet.types.js';
import {
    type PaperUtilizeDefinition,
    type PaperUtilizeItem,
    type PaperUtilizeRow,
} from './paper-sheet-utilize.types.js';

// D&D 5e also labels target responses and escape checks as Action. Map only
// the activity that represents the holder's 2024 Utilize action.
const options: readonly (readonly [string, string, PaperUtilizeDefinition])[] =
    [
        [
            'rope',
            'Rope',
            {
                label: 'Tie a knot',
                summary: 'DC 10 Dexterity (Sleight of Hand)',
                activityName: 'Tie Knot',
            },
        ],
        [
            'healers-kit',
            "Healer's Kit",
            {
                label: 'Stabilize a creature',
                summary: 'Unconscious creature at 0 HP · 1 use · no check',
                activityName: 'Stabilize',
            },
        ],
        [
            'climbers-kit',
            "Climber's Kit",
            {
                label: 'Anchor yourself',
                summary: 'Stay within 25 ft of the anchor',
            },
        ],
        [
            'hunting-trap',
            'Hunting Trap',
            {
                label: 'Set a hunting trap',
                summary: 'Fasten the chain to a fixed object',
            },
        ],
        [
            'ball-bearings',
            'Ball Bearings',
            {
                label: 'Scatter ball bearings',
                summary:
                    '10-ft square · DC 10 Dexterity save against falling prone',
                activityName: 'Spill Ball Bearings',
            },
        ],
        [
            'thieves-tools',
            "Thieves' Tools",
            {
                label: 'Pick a lock or disarm a trap',
                summary: 'DC 15 Dexterity with Thieves’ Tools',
                activityName: 'Pick a Lock/Disarm a Trap',
            },
        ],
        [
            'herbalism-kit',
            'Herbalism Kit',
            {
                label: 'Identify a plant',
                summary: 'DC 10 Intelligence with an Herbalism Kit',
                activityName: 'Identify Plant',
            },
        ],
        [
            'cartographers-tools',
            "Cartographer's Tools",
            {
                label: 'Draft a map of a small area',
                summary: 'DC 15 Wisdom with Cartographer’s Tools',
                activityName: 'Draft a Map',
            },
        ],
        [
            'leatherworkers-tools',
            "Leatherworker's Tools",
            {
                label: 'Add a design to leather',
                summary: 'DC 10 Dexterity with Leatherworker’s Tools',
                activityName: 'Add Design',
            },
        ],
        [
            'tinkers-tools',
            "Tinker's Tools",
            {
                label: 'Assemble a Tiny item from scrap',
                summary: 'DC 20 Dexterity · lasts 1 minute',
                activityName: 'Assemble a Tiny Item',
            },
        ],
        [
            'carpenters-tools',
            "Carpenter's Tools",
            {
                label: 'Seal or pry open a door or container',
                summary: 'DC 20 Strength with Carpenter’s Tools',
                activityName: 'Seal or Pry Open',
            },
        ],
        [
            'chain',
            'Chain',
            {
                label: 'Bind a creature with a chain',
                summary:
                    'DC 13 Strength (Athletics) · within 5 ft, grappled, incapacitated, or restrained',
                activityName: 'Wrap Chain Check',
            },
        ],
    ];

const byIdentifier = new Map(
    options.map(([id, , definition]) => [id, definition]),
);
const byName = new Map(
    options.map(([, name, definition]) => [name, definition]),
);

export function getUtilizeDefinition(
    item: PaperUtilizeItem,
    isGM: boolean,
): PaperUtilizeDefinition | undefined {
    const identifier = item.identifier;
    // Older and imported copies can lack the canonical identifier. Match the
    // standard item name while preserving identifier-based lookup for renames.
    const definition =
        (identifier ? byIdentifier.get(identifier) : undefined) ??
        byName.get(item.name);
    if (
        !definition ||
        (item.system.identified === false && !isGM) ||
        item.system.quantity === 0 ||
        item.system.source?.rules === '2014' ||
        item.isHidden
    )
        return;
    return definition;
}

function getUtilizeActivity(item: PaperUtilizeItem, name: string | undefined) {
    if (!name) return;
    let match: PaperActivity | undefined;
    for (const activity of item.system.activities?.contents ?? []) {
        if (activity.name !== name) continue;
        if (match) return;
        match = activity;
    }
    if (match && !match.isHidden && match.id && match.use) return match;
}

function getRemainingUses(item: PaperUtilizeItem, activity?: PaperActivity) {
    const uses = item.system.uses;
    if (!uses?.max || typeof uses.value !== 'number') return;
    if (
        activity?.consumption?.targets?.some(
            ({ type, target }) =>
                type === 'itemUses' && (!target || target === item.id),
        )
    )
        return uses.value;
}

export function prepareUtilizeRow(
    item: PaperUtilizeItem,
    definition: PaperUtilizeDefinition,
    canEdit: boolean,
): PaperUtilizeRow {
    const activity = getUtilizeActivity(item, definition.activityName);
    const remainingUses = getRemainingUses(item, activity);
    const canOpenDetails = canEdit && item.isOwner;
    return {
        id: item.id,
        name: item.name,
        img: item.img,
        label: definition.label,
        summary: definition.summary,
        activityId: activity?.id,
        remainingUses,
        hasRemainingUses: remainingUses !== undefined,
        canUse:
            canOpenDetails && activity?.canUse === true && remainingUses !== 0,
        canOpenDetails,
    };
}

export function getUsableUtilizeActivity(
    item: PaperUtilizeItem,
    id: string,
    isGM: boolean,
) {
    const definition = getUtilizeDefinition(item, isGM);
    const activity = getUtilizeActivity(item, definition?.activityName);
    if (
        activity?.id === id &&
        activity.canUse &&
        getRemainingUses(item, activity) !== 0
    )
        return activity;
}
