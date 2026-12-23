import { type ShipScope, type ShipState } from './ship.types.js';

export interface ShipUndo {
    id: string;
    scope: ShipScope;
    summary: string;
    revisions: ShipState['revisions'];
    relatedScopes: readonly ShipScope[];
    watched?: readonly ShipScope[];
    changes: { key: string; before: unknown; after: unknown }[];
}

export type ShipLogValue = string | number | boolean | null;

export type ShipLogCorrection =
    | {
          key: string;
          rowId?: string;
          field?: string;
          before: ShipLogValue;
          after: ShipLogValue;
      }
    | {
          key: string;
          rowId: string;
          rowBefore: Record<string, ShipLogValue> | null;
          rowAfter: Record<string, ShipLogValue> | null;
          index: number;
      };

export interface ShipUndoHistoryEntry {
    id: string;
    at: number;
    watched?: readonly ShipScope[];
    relatedScopes?: readonly ShipScope[];
    undo?: ShipUndo;
    corrections?: ShipLogCorrection[];
}
