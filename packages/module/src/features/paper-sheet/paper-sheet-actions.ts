import { type FilePickerConfiguration } from '@client/applications/apps/file-picker.mjs';
import { ABILITIES, SKILLS, hasKey } from './paper-sheet-data.ts';
import {
    type PaperActor,
    type PaperDialogHost,
    type TokenizerApi,
} from './paper-sheet.types.js';

function hasTokenizer(api: unknown): api is TokenizerApi {
    return (
        api !== null &&
        typeof api === 'object' &&
        'openEditor' in api &&
        typeof api.openEditor === 'function'
    );
}

export async function openPaperPortrait(
    host: PaperDialogHost,
    actor: PaperActor,
    canReadStats: boolean,
    isEditing: boolean,
    canEdit: () => boolean,
) {
    const artwork = canReadStats ? await actor.getPreferredArtwork() : null;
    const src = artwork?.src ?? actor.img;
    const { ImagePopout, FilePicker } = foundry.applications.apps;
    if (isEditing && canEdit()) {
        const module = game.modules.get('tokenizer-2');
        const api = module && 'api' in module ? module.api : undefined;
        if (hasTokenizer(api)) {
            await api.openEditor(
                actor,
                actor.isToken ? actor.token : undefined,
            );
            return;
        }
        const isToken = artwork?.isToken === true;
        // Foundry supplies the remaining picker options from DEFAULT_OPTIONS.
        const pickerOptions: Partial<FilePickerConfiguration> = {
            current: src ?? '',
            type: isToken ? 'imagevideo' : 'image',
            callback: async (path: string) => {
                if (!canEdit()) return;
                if (isToken && actor.isToken && actor.token)
                    await actor.token.update({ 'texture.src': path });
                else
                    await actor.update({
                        [isToken ? 'prototypeToken.texture.src' : 'img']: path,
                    });
            },
        };
        await host._renderChild(
            new FilePicker.implementation(
                pickerOptions as FilePickerConfiguration,
            ),
        );
    } else if (src) {
        await host._renderChild(
            new ImagePopout({
                src,
                uuid: actor.uuid,
                window: { title: actor.name ?? '' },
            }),
        );
    }
}

export async function togglePaperArtwork(actor: PaperActor) {
    await actor.setFlag(
        'dnd5e',
        'showTokenPortrait',
        actor.getFlag('dnd5e', 'showTokenPortrait') !== true,
    );
}

export async function recoverPaperActor(
    actor: PaperActor,
    target: HTMLElement,
) {
    switch (target.dataset.operation) {
        case 'short':
            await actor.shortRest();
            break;
        case 'long':
            await actor.longRest();
            break;
        case 'inspiration':
            await actor.update({
                'system.attributes.inspiration':
                    !actor.system.attributes.inspiration,
            });
            break;
        case 'concentration':
            await actor.endConcentration();
            break;
        case 'restoreForm':
            if (actor.isPolymorphed) await actor.revertOriginalForm();
            break;
    }
}

export async function rollPaperActor(
    host: PaperDialogHost,
    actor: PaperActor,
    event: PointerEvent,
    target: HTMLElement,
) {
    const key = target.dataset.key;
    const dialog = { sheet: host };
    if (target.dataset.roll === 'initiative') {
        await actor.rollInitiativeDialog({ event }, dialog);
    } else if (target.dataset.roll === 'concentration') {
        await actor.rollConcentration({ event }, dialog);
    } else if (target.dataset.roll === 'death') {
        await actor.rollDeathSave({ event, legacy: false }, dialog);
    } else if (target.dataset.roll === 'skill' && hasKey(SKILLS, key)) {
        await actor.rollSkill({ skill: key, event }, dialog);
    } else if (hasKey(ABILITIES, key)) {
        if (target.dataset.roll === 'check')
            await actor.rollAbilityCheck({ ability: key, event }, dialog);
        else if (target.dataset.roll === 'save')
            await actor.rollSavingThrow({ ability: key, event }, dialog);
    }
}
