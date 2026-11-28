import { ResourceUtils } from '@template/dnd5e-core';
import {
    type ApplicationClosingOptions,
    type ApplicationRenderContext,
} from '@client/applications/_types.mjs';
import { type ApplicationV2 as FoundryApplication } from '@client/applications/api/_module.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { settings } from '../../settings.ts';
import {
    ABILITIES,
    FIELD_PATHS,
    SKILLS,
    VIEWS,
    canUseItem,
    getFieldValue,
    getPreparedChecks,
    hasKey,
    isPaperItem,
    parseFieldValue,
    signed,
} from './paper-sheet-data.ts';
import {
    type NativeChildRenderer,
    type PaperActor,
    type PaperDraft,
    type PaperField,
    type PaperPartState,
    type PaperView,
} from './paper-sheet.types.js';

const template = `modules/${MODULE_ID}/templates`;
const inventoryTypes = new Set([
    'weapon',
    'equipment',
    'consumable',
    'tool',
    'loot',
    'container',
]);
const identityTypes = new Set(['class', 'subclass', 'race', 'background']);
const fields = 'input[data-paper-field]';
const viewLinks = Object.entries(VIEWS);

function isInput(target: EventTarget | null): target is HTMLInputElement {
    // A popped-out application's elements can have been created in another window.
    return (
        target !== null && 'nodeName' in target && target.nodeName === 'INPUT'
    );
}

function hasChildRenderer(app: object): app is NativeChildRenderer {
    return 'renderChild' in app && typeof app.renderChild === 'function';
}

// Define the sheet during init so importing the module does not evaluate a Foundry class.
export function registerPaperSheet(): void {
    const { ApplicationV2, HandlebarsApplicationMixin } =
        foundry.applications.api;
    const { ActorSheetV2 } = foundry.applications.sheets;

    class PaperCharacterSheet extends HandlebarsApplicationMixin(
        ActorSheetV2<PaperActor>,
    ) {
        static override DEFAULT_OPTIONS = {
            classes: ['paper-character-sheet'],
            window: { resizable: true },
            position: { width: 1300, height: 760 },
            viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED,
            sheetConfig: true,
            actions: {
                paperView: PaperCharacterSheet.#selectView,
                paperMode: PaperCharacterSheet.#toggleMode,
                paperRoll: PaperCharacterSheet.#roll,
                paperItem: PaperCharacterSheet.#itemAction,
            },
        };

        static override PARTS = {
            summary: { template: `${template}/summary.hbs` },
            navigation: { template: `${template}/navigation.hbs` },
            body: { template: `${template}/body.hbs`, scrollable: [''] },
        };

        #view: PaperView = 'character';
        #isEditing = false;
        #scroll = new Map<PaperView, number>();
        #sections = new Map<string, boolean>();
        #pendingFields = new Set<PaperField>();
        #pendingUses = new Set<string>();

        get #canReadStats(): boolean {
            return this.actor.testUserPermission(game.user, 'OBSERVER');
        }

        /** D&D roll and activity dialogs call this method to render in the sheet's window. */
        _renderChild(app: FoundryApplication): Promise<FoundryApplication> {
            // The installed type declarations omit the public v14 renderChild API.
            if (hasChildRenderer(this)) return this.renderChild(app);
            return app.render({ force: true });
        }

        protected override async _preparePartContext(
            partId: string,
            context: ApplicationRenderContext,
            options: HandlebarsRenderOptions,
        ) {
            const base = await super._preparePartContext(
                partId,
                context,
                options,
            );
            const actor = this.actor;
            const canReadStats = this.#canReadStats;
            const canEdit = this.isEditable;
            if (partId === 'summary') {
                const identity = {
                    ...base,
                    name: actor.name,
                    img: actor.img,
                    canReadStats,
                    canEdit,
                    canEditName: canEdit && this.#isEditing,
                };
                if (!canReadStats) return identity;
                const {
                    ac,
                    init,
                    movement,
                    prof,
                    inspiration: hasInspiration,
                } = actor.system.attributes;
                return {
                    ...identity,
                    hp: ResourceUtils.getHitPoints(actor),
                    ac: ac.value,
                    initiative: signed(init.total),
                    speed: movement.speeds.walk,
                    speedUnits: movement.units,
                    proficiency: signed(prof),
                    hasInspiration,
                    level: actor.system.details.level,
                };
            }
            if (partId === 'navigation') {
                return {
                    ...base,
                    canReadStats,
                    canEdit,
                    isEditing: this.#isEditing,
                    views: viewLinks.map(([id, label]) => ({
                        id,
                        label,
                        isActive: id === this.#view,
                    })),
                };
            }
            if (!canReadStats) return { ...base, canReadStats };

            const view = this.#view;
            const rows = [];
            for (const item of actor.items) {
                const isInView =
                    view === 'character'
                        ? item.type === 'feat' || item.type === 'weapon'
                        : view === 'spells'
                          ? item.type === 'spell'
                          : view === 'inventory'
                            ? inventoryTypes.has(item.type)
                            : identityTypes.has(item.type);
                if (!isInView || !isPaperItem(item)) continue;
                rows.push({
                    id: item.id,
                    name: item.name,
                    img: item.img,
                    type: item.type,
                    quantity: item.system.quantity,
                    level: item.system.level,
                    canUse: canEdit && view !== 'details' && canUseItem(item),
                    canEdit: canEdit && item.isOwner,
                });
            }
            if (view === 'spells')
                rows.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
            return {
                ...base,
                view,
                canReadStats,
                canEdit,
                rows,
                isCharacter: view === 'character',
                isSpells: view === 'spells',
                isInventory: view === 'inventory',
                title:
                    view === 'character' ? 'Actions & features' : VIEWS[view],
                ...(view === 'character' ? getPreparedChecks(actor) : {}),
                ...(view === 'spells'
                    ? {
                          slots: ResourceUtils.getSpellSlots(actor).map(
                              (slot) => ({
                                  ...slot,
                                  isPact: slot.key === 'pact',
                              }),
                          ),
                      }
                    : {}),
            };
        }

        protected override async _onRender(
            context: object,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._onRender(context, options);
            this.element.dataset.paperTheme = settings.get('theme');
        }

        protected override _attachPartListeners(
            partId: string,
            html: HTMLElement,
            options: HandlebarsRenderOptions,
        ): void {
            super._attachPartListeners(partId, html, options);
            if (partId !== 'summary') return;
            // The part owns these listeners. Replacing it releases them with its DOM.
            html.addEventListener('change', (event) => {
                const input = event.target;
                if (isInput(input)) void this.#commitField(input);
            });
            html.addEventListener('keydown', (event) => {
                const input = event.target;
                if (
                    event.key !== 'Enter' ||
                    !isInput(input) ||
                    !input.matches(fields)
                )
                    return;
                event.preventDefault();
                void this.#commitField(input);
                input.blur();
            });
        }

        protected override _preSyncPartState(
            partId: string,
            next: HTMLElement,
            prior: HTMLElement,
            state: PaperPartState,
        ): void {
            super._preSyncPartState(partId, next, prior, state);
            if (partId === 'summary') {
                const focused = prior.ownerDocument.activeElement;
                for (const input of prior.querySelectorAll<HTMLInputElement>(
                    fields,
                )) {
                    const isFocused = focused === input;
                    if (!isFocused && input.value === input.defaultValue)
                        continue;
                    state.drafts ??= new Map<string, PaperDraft>();
                    state.drafts.set(input.dataset.paperField ?? '', {
                        value: input.value,
                        base: input.defaultValue,
                        isFocused,
                        selectionStart: input.selectionStart,
                        selectionEnd: input.selectionEnd,
                    });
                }
            } else if (partId === 'body') {
                this.#rememberBody(prior);
            }
        }

        protected override _syncPartState(
            partId: string,
            next: HTMLElement,
            prior: HTMLElement,
            state: PaperPartState,
        ): void {
            super._syncPartState(partId, next, prior, state);
            if (partId === 'summary' && state.drafts) {
                for (const input of next.querySelectorAll<HTMLInputElement>(
                    fields,
                )) {
                    const draft = state.drafts.get(
                        input.dataset.paperField ?? '',
                    );
                    if (!draft) continue;
                    if (draft.value !== draft.base) {
                        input.defaultValue = draft.base;
                        input.value = draft.value;
                    }
                    if (
                        draft.isFocused &&
                        next.ownerDocument.activeElement !== input
                    ) {
                        input.focus({ preventScroll: true });
                        if (
                            draft.selectionStart !== null &&
                            draft.selectionEnd !== null
                        ) {
                            input.setSelectionRange(
                                draft.selectionStart,
                                draft.selectionEnd,
                            );
                        }
                    }
                }
            } else if (partId === 'body') {
                this.#restoreBody(next);
            }
        }

        protected override async _onFirstRender(
            context: object,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._onFirstRender(context, options);
            const body = this.parts.body;
            if (body) this.#restoreBody(body);
        }

        protected override async _preClose(
            options: ApplicationClosingOptions,
        ): Promise<void> {
            const body = this.parts.body;
            if (body) this.#rememberBody(body);
            await super._preClose(options);
        }

        #rememberBody(body: HTMLElement): void {
            const view = body.dataset.paperView;
            if (!hasKey(VIEWS, view)) return;
            this.#scroll.set(view, body.scrollTop);
            for (const section of body.querySelectorAll<HTMLDetailsElement>(
                'details[data-section]',
            )) {
                this.#sections.set(
                    `${view}:${section.dataset.section}`,
                    section.open,
                );
            }
        }

        #restoreBody(body: HTMLElement): void {
            const view = body.dataset.paperView;
            if (!hasKey(VIEWS, view)) return;
            for (const section of body.querySelectorAll<HTMLDetailsElement>(
                'details[data-section]',
            )) {
                section.open =
                    this.#sections.get(`${view}:${section.dataset.section}`) ??
                    section.open;
            }
            body.scrollTop = this.#scroll.get(view) ?? 0;
        }

        async #commitField(input: HTMLInputElement): Promise<void> {
            const key = input.dataset.paperField;
            if (
                !hasKey(FIELD_PATHS, key) ||
                !this.isEditable ||
                !this.#canReadStats ||
                (key === 'name' && !this.#isEditing) ||
                this.#pendingFields.has(key)
            )
                return;
            const base = input.defaultValue;
            const submitted = input.value;
            if (base === submitted) return;
            const value = parseFieldValue(key, submitted);
            const current = getFieldValue(this.actor, key);
            if (value === undefined || current !== base) {
                input.defaultValue = current;
                input.value = current;
                ui.notifications.warn(
                    value === undefined
                        ? 'Enter a valid value.'
                        : 'This field changed on another client. Check the current value and try again.',
                );
                return;
            }
            this.#pendingFields.add(key);
            input.defaultValue = submitted;
            try {
                await this.actor.update({ [FIELD_PATHS[key]]: value });
                if (input.isConnected && input.value === submitted) {
                    input.value = input.defaultValue = getFieldValue(
                        this.actor,
                        key,
                    );
                }
            } catch (error) {
                if (input.isConnected) input.defaultValue = base;
                ui.notifications.error(
                    error instanceof Error
                        ? error.message
                        : 'Could not update the character.',
                );
            } finally {
                this.#pendingFields.delete(key);
            }
        }

        static async #selectView(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            const view = target.dataset.view;
            if (
                !hasKey(VIEWS, view) ||
                view === this.#view ||
                !this.#canReadStats
            )
                return;
            this.#view = view;
            const options: Partial<HandlebarsRenderOptions> = {
                force: false,
                parts: ['navigation', 'body'],
            };
            await this.render(options);
        }

        static async #toggleMode(this: PaperCharacterSheet): Promise<void> {
            if (!this.isEditable) return;
            this.#isEditing = !this.#isEditing;
            const options: Partial<HandlebarsRenderOptions> = {
                force: false,
                parts: ['summary', 'navigation'],
            };
            await this.render(options);
        }

        static async #roll(
            this: PaperCharacterSheet,
            event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (!this.isEditable) return;
            const key = target.dataset.key;
            const dialog = { sheet: this };
            if (target.dataset.roll === 'skill' && hasKey(SKILLS, key)) {
                await this.actor.rollSkill({ skill: key, event }, dialog);
            } else if (hasKey(ABILITIES, key)) {
                if (target.dataset.roll === 'check')
                    await this.actor.rollAbilityCheck(
                        { ability: key, event },
                        dialog,
                    );
                else if (target.dataset.roll === 'save')
                    await this.actor.rollSavingThrow(
                        { ability: key, event },
                        dialog,
                    );
            }
        }

        static async #itemAction(
            this: PaperCharacterSheet,
            event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (!this.isEditable) return;
            const id =
                target.closest<HTMLElement>('[data-item-id]')?.dataset.itemId;
            if (!id) return;
            const item = this.actor.items.get(id);
            if (!item?.isOwner || !isPaperItem(item)) return;
            if (target.dataset.operation === 'chat') {
                await item.displayCard();
            } else if (
                target.dataset.operation === 'use' &&
                !this.#pendingUses.has(id) &&
                canUseItem(item)
            ) {
                this.#pendingUses.add(id);
                try {
                    await item.use({ event }, { options: { sheet: this } });
                } finally {
                    this.#pendingUses.delete(id);
                }
            } else if (target.dataset.operation === 'edit') {
                const sheet = item.sheet;
                if (sheet instanceof ApplicationV2) {
                    await this._renderChild(sheet);
                } else {
                    sheet?.render(true);
                }
            }
        }
    }

    // Foundry derives its sheet identifier from the constructor name. Keep it stable across minified builds.
    Object.defineProperty(PaperCharacterSheet, 'name', {
        value: 'PaperCharacterSheet',
    });
    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        Actor,
        MODULE_ID,
        PaperCharacterSheet,
        {
            label: 'Paper Character Sheet',
            types: ['character'],
            makeDefault: false,
            canBeDefault: false,
        },
    );
}
