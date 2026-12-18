import {
    type AbilityKey,
    type Dnd5eCharacter,
    type SkillKey,
} from '@template/dnd5e-core';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';
import { type ApplicationRenderOptions } from '@client/applications/_types.mjs';
import { type Collection } from '@common/utils/_module.mjs';
import { type PaperContainerCapacity } from './paper-sheet-inventory.types.js';

export type PaperView = 'character' | 'spells' | 'inventory' | 'details';

export type PaperSearchQueries = Record<
    'actions' | 'utilize' | 'class-features' | 'spells' | 'inventory',
    string
>;

export interface PaperInputPermissions {
    canEdit(): boolean;
    canReadStats(): boolean;
    isEditing(): boolean;
}

export interface PaperRenderState {
    view: PaperView;
    isUtilizeView: boolean;
    canReadStats: boolean;
    canEdit: boolean;
    isEditing: boolean;
    isDark: boolean;
    isContainerView: boolean;
    storageId: string;
    search: PaperSearchQueries;
    previews: WeakMap<PaperItem, { source: string; text: string }>;
}

export type PaperField = 'name' | 'hp' | 'tempHp';

export type PaperStat =
    'initiative' | 'perception' | 'proficiency' | 'ac' | 'speed';

export interface PaperStatChange {
    key?: string;
    type: string;
    value: string;
}

export interface PaperStatChangeOptions {
    replacementData?: Record<string, unknown>;
    // boolean-name-exempt: Name used by Foundry's Active Effect handler API.
    modifyTarget?: boolean;
}

export interface PaperActor extends Dnd5eCharacter {
    readonly concentration?: { effects: ReadonlySet<unknown> };
    readonly isPolymorphed?: boolean;
    readonly spellcastingClasses?: Record<string, PaperSpellcastingClass>;
    readonly itemTypes: Partial<
        Record<
            'class' | 'subclass' | 'race' | 'background',
            readonly PaperIdentityItem[]
        >
    >;
    system: Dnd5eCharacter['system'] & {
        hasFavorite(id: string): boolean;
        addFavorite(favorite: { id: string; type: 'item' }): Promise<unknown>;
        removeFavorite(id: string): Promise<unknown>;
        skills: Record<
            SkillKey,
            Dnd5eCharacter['system']['skills'][SkillKey] & {
                ability: AbilityKey;
                value: number;
            }
        >;
        attributes: Dnd5eCharacter['system']['attributes'] & {
            ac: { value: number };
            init: { total: number };
            movement: { speeds: { walk: number }; units: string };
            hd: { value: number; max: number };
            death: { success: number; failure: number };
            encumbrance: { value: number; max: number };
            spell: { abilityLabel?: string; attack: number; dc: number };
            // boolean-name-exempt: Native D&D actor attribute.
            inspiration: boolean;
        };
        details: {
            level: number;
            appearance: string;
            alignment: string;
            biography: { value: string };
            race?: PaperIdentityItem | null;
            background?: PaperIdentityItem | null;
        };
        currency: Record<string, number>;
    };
    getPreferredArtwork(): Promise<PaperArtwork>;
    rollAbilityCheck(
        config: { ability: AbilityKey; event: PointerEvent },
        dialog: PaperRollDialog,
    ): Promise<unknown>;
    rollSavingThrow(
        config: { ability: AbilityKey; event: PointerEvent },
        dialog: PaperRollDialog,
    ): Promise<unknown>;
    rollSkill(
        config: { skill: SkillKey; event: PointerEvent },
        dialog: PaperRollDialog,
    ): Promise<unknown>;
    rollInitiativeDialog(
        config: { event: PointerEvent },
        dialog: PaperRollDialog,
    ): Promise<unknown>;
    rollDeathSave(
        config: {
            event: PointerEvent;
            // boolean-name-exempt: D&D 5e uses this option to select its modern death save API.
            legacy: false;
        },
        dialog: PaperRollDialog,
    ): Promise<unknown>;
    rollConcentration(
        config: { event: PointerEvent },
        dialog: PaperRollDialog,
    ): Promise<unknown>;
    endConcentration(): Promise<unknown>;
    revertOriginalForm(): Promise<unknown>;
    shortRest(): Promise<unknown>;
    longRest(): Promise<unknown>;
}

export interface PaperSpellcastingClass {
    name: string | null;
    subclass?: { name: string | null };
    system: { spellcasting: { progression: string } };
    spellcasting: {
        progression: string;
        preparation?: { value: number; max: number | null };
    };
}

export interface PaperArtwork {
    src: string;
    isToken: boolean;
    isVideo: boolean;
    isRandom: boolean;
}

export interface TokenizerApi {
    openEditor(
        actor: PaperActor,
        token?: PaperActor['token'],
    ): Promise<unknown>;
}

export interface PaperIdentityItem {
    readonly name: string | null;
}

export interface PaperSkillRow {
    key: SkillKey;
    label: string;
    modifier: string;
    isProficient: boolean;
}

export interface PaperItemRow {
    id: string | null;
    name: string | null;
    img: string | null;
    subtitle: string;
    level?: number;
    canUse: boolean;
    canEdit: boolean;
    preparation?: string;
    isPrepared?: boolean;
    canTogglePreparation?: boolean;
    isEquipped?: boolean;
    canEquip?: boolean;
    isContainer?: boolean;
    canDrag?: boolean;
    isFavorite?: boolean;
    canMove?: boolean;
    isStored?: boolean;
    locationId?: string;
    locationName?: string;
    originalName?: string;
    preview?: string;
    activityLabels?: PaperActivityLabel[];
}

export interface PaperActivityLabel {
    name?: string;
    attack?: string;
    damage: string;
}

export interface PaperRollDialog {
    sheet: PaperDialogHost;
}

export interface PaperDialogHost {
    _renderChild(
        app: ApplicationV2,
        options?: Partial<ApplicationRenderOptions>,
    ): Promise<unknown>;
}

export interface NativeChildRenderer {
    renderChild(
        app: ApplicationV2,
        options?: Partial<ApplicationRenderOptions>,
    ): Promise<ApplicationV2>;
}

export interface PaperItem {
    hasRecharge?: boolean;
    readonly isHidden?: boolean;
    system: {
        activities?: Pick<
            Collection<string, PaperActivity>,
            'some' | 'contents'
        >;
        quantity?: number;
        source?: { rules?: string };
        uses?: { max?: number | null; value?: number };
        container?: string | null;
        level?: number;
        type?: { value?: string; baseItem?: string };
        properties?: ReadonlySet<string>;
        capacity?: { count?: number; weight?: { units: string } };
        contentsCount?: number | Promise<number>;
        contentsWeight?: number | Promise<number>;
        computeCapacity?(): Promise<PaperContainerCapacity>;
        totalWeightIn?(units: string): number | Promise<number>;
        prepared?: number;
        canPrepare?: boolean;
        // boolean-name-exempt: Native D&D item identification field.
        identified?: boolean;
        // boolean-name-exempt: Native D&D item equipment state.
        equipped?: boolean;
        description?: { value: string; unidentified?: string };
    };
    use(
        config: { event: PointerEvent },
        dialog: { options: { sheet: PaperDialogHost } },
    ): Promise<unknown>;
    displayCard(): Promise<unknown>;
}

export interface PaperActivity {
    readonly canUse: boolean;
    readonly isHidden: boolean;
    readonly name: string;
    readonly id?: string;
    readonly consumption?: {
        targets?: readonly { type: string; target?: string | null }[];
    };
    use?(
        config: { event: PointerEvent },
        dialog: { options: { sheet: PaperDialogHost } },
    ): Promise<unknown>;
    readonly labels?: {
        toHit?: string;
        damages?: readonly { formula?: string; label?: string }[];
    };
}

export interface PaperDraft {
    value: string;
    base: string;
    isFocused: boolean;
    selectionStart: number | null;
    selectionEnd: number | null;
}

export interface PaperPartState {
    drafts?: Map<string, PaperDraft>;
}
