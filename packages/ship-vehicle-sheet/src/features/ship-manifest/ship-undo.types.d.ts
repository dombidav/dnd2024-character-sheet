import { type ShipScope, type ShipState } from './ship.types.js';

export interface ShipUndo {
    id: string;
    scope: ShipScope;
    summary: string;
    revisions: ShipState['revisions'];
    relatedScopes: readonly ShipScope[];
    changes: { key: string; before: unknown; after: unknown }[];
}
