import { type Actor, type Item } from '@client/documents/_module.mjs';
import { type PaperItem } from './paper-sheet.types.js';

export type PaperInventoryItem = Item<Actor> & PaperItem;

export interface PaperStorageLocation {
    id: string;
    name: string;
    originalName?: string;
    capacity?: string;
    item?: PaperInventoryItem;
}

export interface PaperContainerCapacity {
    value: number;
    max: number;
    units?: string;
    // boolean-name-exempt: Native D&D capacity descriptor field.
    hidden?: boolean;
}
