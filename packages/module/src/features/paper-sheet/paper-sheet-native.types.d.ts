import { type HandlebarsApplication } from '@client/applications/api/handlebars-application.mjs';
import { type PaperActor } from './paper-sheet.types.js';

export type PaperWorkflow =
    | 'inventory'
    | 'spells'
    | 'features'
    | 'details'
    | 'effects'
    | 'biography'
    | 'specialTraits'
    | 'abilityScores'
    | 'sidebar'
    | 'header'
    | 'bastion'
    | 'renown';

export interface PaperNativeSheet extends HandlebarsApplication {
    _onDrop(event: DragEvent): Promise<void>;
    _addDocument(event: PointerEvent, target: HTMLElement): unknown;
}

export interface PaperNativeSheetClass {
    new (options: {
        document: PaperActor;
        sheetConfig?: boolean;
        position?: { width: number; height: number };
    }): PaperNativeSheet;
    DEFAULT_OPTIONS: object;
    hasBastion?(actor: PaperActor): boolean;
    hasRenown?(actor: PaperActor): boolean;
}
