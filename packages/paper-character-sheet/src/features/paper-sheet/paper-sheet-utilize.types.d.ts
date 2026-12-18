import { type PaperItem } from './paper-sheet.types.js';

export interface PaperUtilizeItem {
    readonly id: string;
    readonly identifier?: string;
    readonly name: string;
    readonly img: string | null;
    readonly isOwner: boolean;
    readonly isHidden?: boolean;
    readonly system: PaperItem['system'];
}

export interface PaperUtilizeDefinition {
    label: string;
    summary: string;
    activityName?: string;
}

export interface PaperUtilizeRow {
    id: string;
    name: string;
    img: string | null;
    label: string;
    summary: string;
    activityId?: string;
    remainingUses?: number;
    hasRemainingUses: boolean;
    canUse: boolean;
    canOpenDetails: boolean;
}
