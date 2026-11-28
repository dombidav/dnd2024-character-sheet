import {
    type AbilityKey,
    type Dnd5eCharacter,
    type SkillKey,
} from '@template/dnd5e-core';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';
import { type Collection } from '@common/utils/_module.mjs';

export type PaperView = 'character' | 'spells' | 'inventory' | 'details';

export type PaperField = 'name' | 'hp' | 'tempHp';

export interface PaperActor extends Dnd5eCharacter {
    system: Dnd5eCharacter['system'] & {
        attributes: Dnd5eCharacter['system']['attributes'] & {
            ac: { value: number };
            init: { total: number };
            movement: { speeds: { walk: number }; units: string };
            // boolean-name-exempt: Native D&D actor attribute.
            inspiration: boolean;
        };
        details: { level: number };
    };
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
}

export interface PaperRollDialog {
    sheet: PaperDialogHost;
}

export interface PaperDialogHost {
    _renderChild(app: ApplicationV2): Promise<unknown>;
}

export interface NativeChildRenderer {
    renderChild(app: ApplicationV2): Promise<ApplicationV2>;
}

export interface PaperItem {
    system: {
        activities?: Pick<Collection<string, PaperActivity>, 'some'>;
        quantity?: number;
        level?: number;
    };
    use(
        config: { event: PointerEvent },
        dialog: { options: { sheet: PaperDialogHost } },
    ): Promise<unknown>;
    displayCard(): Promise<unknown>;
}

export interface PaperActivity {
    readonly canUse: boolean;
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
