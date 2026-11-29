import { type HandlebarsApplication } from '@client/applications/api/handlebars-application.mjs';
import { type ApplicationRenderOptions } from '@client/applications/_types.mjs';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';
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
    _addDocumentItemTypes(tab: string): string[];
    _renderAttunement(context: object, options: ApplicationRenderOptions): void;
    _renderSpellbook(context: object, options: ApplicationRenderOptions): void;
    _onDropCreateItems(
        event: PointerEvent,
        items: object[],
        options: { behavior: 'copy' },
    ): Promise<unknown>;
    _renderChild(
        app: ApplicationV2,
        options?: Partial<ApplicationRenderOptions>,
    ): Promise<unknown>;
}

export interface PaperCompendiumBrowser {
    selectOne(
        options: { filters: { locked: { types: Set<string> } } },
        renderOptions?: object,
    ): Promise<string | null>;
}

export interface PaperNativeSheetClass {
    new (options: {
        document: PaperActor;
        position?: { width: number; height: number };
    }): PaperNativeSheet;
    DEFAULT_OPTIONS: object;
    MODES: { EDIT: number; PLAY: number };
    hasBastion?(actor: PaperActor): boolean;
    hasRenown?(actor: PaperActor): boolean;
}
