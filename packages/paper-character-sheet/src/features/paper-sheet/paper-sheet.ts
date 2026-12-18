import { preparePaperContext } from './paper-sheet-context.ts';
import { createPaperInputs } from './paper-sheet-inputs.ts';
import { getUsableUtilizeActivity } from './paper-sheet-utilize.ts';
import {
    type ApplicationClosingOptions,
    type ApplicationRenderContext,
    type ApplicationRenderOptions,
} from '@client/applications/_types.mjs';
import { type ApplicationV2 as FoundryApplication } from '@client/applications/api/_module.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { settings } from '../../settings.ts';
import { openStatEditor } from './paper-sheet-stats.ts';
import {
    openPaperPortrait,
    recoverPaperActor,
    rollPaperActor,
    togglePaperArtwork,
} from './paper-sheet-actions.ts';
import { getInventoryChest, subscribeToChest } from './paper-sheet-chest.ts';
import {
    attachCompactPaperWindow,
    fitPaperWindow,
    isCompactPaperViewport,
} from './paper-sheet-mobile.ts';
import {
    carriedGear,
    getInventoryItem,
    isInventoryItem,
    moveInventoryItem,
    unpackedGear,
} from './paper-sheet-inventory.ts';
import {
    addInventoryContainer,
    handleInventoryDrop,
    openMoveDialog,
    removeInventoryContainer,
    renameInventoryContainer,
    startInventoryDrag,
} from './paper-sheet-inventory-ui.ts';
import {
    dropPaperItem,
    openActorConfig,
    openCurrencyManager,
    openItemAcquisition,
    openPaperWorkflow,
} from './paper-sheet-native.ts';
import {
    VIEWS,
    canToggleSpellPreparation,
    canUseItem,
    hasKey,
    isPaperItem,
} from './paper-sheet-data.ts';
import {
    type NativeChildRenderer,
    type PaperActor,
    type PaperItem,
    type PaperPartState,
    type PaperView,
} from './paper-sheet.types.js';

const template = `modules/${MODULE_ID}/templates`;
const actorConfigs = {
    slots: 'SpellSlotsConfig',
    hp: 'HitPointsConfig',
    hitDice: 'HitDiceConfig',
    death: 'DeathConfig',
    concentration: 'ConcentrationConfig',
    movement: 'MovementSensesConfig',
    senses: 'MovementSensesConfig',
};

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
            // Swipe treats windows with a mobile-* class as responsive and keeps their rendered size.
            classes: ['paper-character-sheet', 'mobile-paper-window'],
            window: { resizable: true },
            position: { width: 1300, height: 760 },
            viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED,
            sheetConfig: true,
            actions: {
                paperView: PaperCharacterSheet.#selectView,
                paperActionView: PaperCharacterSheet.#selectActionView,
                paperMode: PaperCharacterSheet.#toggleMode,
                paperRoll: PaperCharacterSheet.#roll,
                paperItem: PaperCharacterSheet.#itemAction,
                paperHpStep: PaperCharacterSheet.#stepHitPoints,
                paperTheme: PaperCharacterSheet.#toggleTheme,
                paperRecovery: PaperCharacterSheet.#recover,
                paperPortrait: PaperCharacterSheet.#openPortrait,
                paperArtwork: PaperCharacterSheet.#toggleArtwork,
                paperStat: PaperCharacterSheet.#configureStat,
                paperWorkflow: PaperCharacterSheet.#openWorkflow,
                paperActorConfig: PaperCharacterSheet.#openActorConfig,
                paperAddItem: PaperCharacterSheet.#addItem,
                paperCurrency: PaperCharacterSheet.#manageCurrency,
                paperStorage: PaperCharacterSheet.#storageAction,
            },
        };

        static override PARTS = {
            summary: { template: `${template}/summary.hbs` },
            navigation: { template: `${template}/navigation.hbs` },
            body: { template: `${template}/body.hbs`, scrollable: [''] },
        };

        #view: PaperView = 'character';
        #isUtilizeView = false;
        #isEditing = false;
        #showContainers = false;
        #storageId = carriedGear.id;
        #unsubscribeChest?: () => void;
        #releaseCompactWindow?: () => void;
        #pendingUses = new Set<string>();
        #pendingItemUpdates = new Set<string>();
        #search = {
            actions: '',
            utilize: '',
            'class-features': '',
            spells: '',
            inventory: '',
        };
        #previews = new WeakMap<PaperItem, { source: string; text: string }>();
        #inputs = createPaperInputs(this.actor, this.#search, {
            canEdit: () => this.isEditable,
            canReadStats: () => this.#canReadStats,
            isEditing: () => this.#isEditing,
        });
        #themeOverride?: { configured: string; theme: 'paper' | 'dark' };

        get #canReadStats(): boolean {
            return this.actor.testUserPermission(game.user, 'OBSERVER');
        }

        get #theme(): 'paper' | 'dark' {
            const configured =
                foundry.applications.apps.DocumentSheetConfig.getSheetThemeForDocument(
                    this.actor,
                );
            if (this.#themeOverride?.configured === configured)
                return this.#themeOverride.theme;
            this.#themeOverride = undefined;
            if (configured === 'dark') return 'dark';
            if (configured === 'light') return 'paper';
            return settings.get('theme');
        }

        /** D&D roll and activity dialogs call this method to render in the sheet's window. */
        _renderChild(
            app: FoundryApplication,
            options?: Partial<ApplicationRenderOptions>,
        ): Promise<FoundryApplication> {
            // The installed type declarations omit the public v14 renderChild API.
            if (hasChildRenderer(this)) return this.renderChild(app, options);
            return app.render({ force: true, ...options });
        }

        protected override async _preFirstRender(
            context: Record<string, unknown>,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._preFirstRender(context, options);
            if (isCompactPaperViewport(window)) {
                options.position = {
                    ...options.position,
                    ...fitPaperWindow(window.innerWidth, window.innerHeight),
                };
            }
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
            return preparePaperContext(partId, base, this.actor, {
                view: this.#view,
                isUtilizeView: this.#isUtilizeView,
                canReadStats: this.#canReadStats,
                canEdit: this.isEditable,
                isEditing: this.#isEditing,
                isDark: partId === 'navigation' && this.#theme === 'dark',
                isContainerView: this.#showContainers,
                storageId: this.#storageId,
                search: this.#search,
                previews: this.#previews,
            });
        }

        protected override async _onRender(
            context: object,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._onRender(context, options);
            this.element.dataset.paperTheme = this.#theme;
            if (this.#view === 'inventory' && this.isEditable) {
                this.#unsubscribeChest ??= subscribeToChest(this.actor, () => {
                    const parts: Partial<HandlebarsRenderOptions> = {
                        parts: ['body'],
                    };
                    void this.render(parts);
                });
            } else {
                this.#unsubscribeChest?.();
                this.#unsubscribeChest = undefined;
            }
        }

        protected override async _onDrop(event: DragEvent): Promise<void> {
            if (!this.isEditable || !this.#canReadStats) return;
            if (
                this.#view === 'inventory' &&
                (await handleInventoryDrop(this.actor, event))
            )
                return;
            const panel =
                this.#view === 'inventory' || this.#view === 'spells'
                    ? this.#view
                    : 'features';
            await dropPaperItem(this, this.actor, panel, event);
        }

        protected override async _onDragStart(event: DragEvent): Promise<void> {
            if (
                this.#view === 'inventory' &&
                this.isEditable &&
                startInventoryDrag(this.actor, event)
            )
                return;
            await super._onDragStart(event);
        }

        protected override _attachPartListeners(
            partId: string,
            html: HTMLElement,
            options: HandlebarsRenderOptions,
        ): void {
            super._attachPartListeners(partId, html, options);
            this.#inputs.attach(partId, html);
        }

        protected override _preSyncPartState(
            partId: string,
            next: HTMLElement,
            prior: HTMLElement,
            state: PaperPartState,
        ): void {
            super._preSyncPartState(partId, next, prior, state);
            this.#inputs.beforeSync(partId, prior, state);
        }

        protected override _syncPartState(
            partId: string,
            next: HTMLElement,
            prior: HTMLElement,
            state: PaperPartState,
        ): void {
            super._syncPartState(partId, next, prior, state);
            this.#inputs.afterSync(partId, next, state);
        }

        protected override async _onFirstRender(
            context: object,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._onFirstRender(context, options);
            this.#releaseCompactWindow = attachCompactPaperWindow(this);
            const body = this.parts.body;
            if (body) this.#inputs.restoreBody(body);
        }

        protected override async _preClose(
            options: ApplicationClosingOptions,
        ): Promise<void> {
            const body = this.parts.body;
            if (body) this.#inputs.rememberBody(body);
            this.#unsubscribeChest?.();
            this.#unsubscribeChest = undefined;
            this.#releaseCompactWindow?.();
            this.#releaseCompactWindow = undefined;
            await super._preClose(options);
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
                parts: ['summary', 'navigation', 'body'],
            };
            await this.render(options);
        }

        static async #selectActionView(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            const view = target.dataset.actionView;
            if (
                !this.#canReadStats ||
                this.#view !== 'character' ||
                (view !== 'weapons' && view !== 'utilize') ||
                this.#isUtilizeView === (view === 'utilize')
            )
                return;
            this.#isUtilizeView = view === 'utilize';
            const options: Partial<HandlebarsRenderOptions> = {
                parts: ['body'],
            };
            await this.render(options);
            this.element
                .querySelector<HTMLElement>(`[data-action-view="${view}"]`)
                ?.focus();
        }

        static async #toggleTheme(this: PaperCharacterSheet): Promise<void> {
            const theme = this.#theme === 'dark' ? 'paper' : 'dark';
            const configured =
                foundry.applications.apps.DocumentSheetConfig.getSheetThemeForDocument(
                    this.actor,
                );
            if (configured) this.#themeOverride = { configured, theme };
            else await settings.set('theme', theme);
            const options: Partial<HandlebarsRenderOptions> = {
                force: false,
                parts: ['navigation'],
            };
            await this.render(options);
        }

        static async #openPortrait(this: PaperCharacterSheet): Promise<void> {
            await openPaperPortrait(
                this,
                this.actor,
                this.#canReadStats,
                this.#isEditing,
                () => this.isEditable,
            );
        }

        static async #toggleArtwork(this: PaperCharacterSheet): Promise<void> {
            if (this.isEditable && this.#canReadStats)
                await togglePaperArtwork(this.actor);
        }

        static async #configureStat(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (this.#isEditing && this.isEditable)
                await openStatEditor(this, this.actor, target.dataset.stat);
        }

        static #stepHitPoints(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): void {
            this.#inputs.stepHitPoints(this.element, target);
        }

        static async #recover(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (this.isEditable) await recoverPaperActor(this.actor, target);
        }

        static async #roll(
            this: PaperCharacterSheet,
            event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (this.isEditable)
                await rollPaperActor(this, this.actor, event, target);
        }

        static async #itemAction(
            this: PaperCharacterSheet,
            event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (!this.isEditable) return;
            const row = target.closest<HTMLElement>('[data-item-id]');
            const id = row?.dataset.itemId;
            if (!id) return;
            const operation = target.dataset.operation;
            if (row?.dataset.paperStored === 'true') {
                const chest = getInventoryChest(this.actor);
                const stored = chest && getInventoryItem(chest, id);
                if (!stored?.isOwner || this.#view !== 'inventory') return;
                if (operation === 'move')
                    await openMoveDialog(this, this.actor, stored);
                else if (operation === 'chat') await stored.displayCard();
                else if (operation === 'edit') {
                    const sheet = stored.sheet;
                    if (sheet instanceof ApplicationV2)
                        await this._renderChild(sheet);
                    else sheet?.render(true);
                }
                return;
            }
            const item = this.actor.items.get(id);
            if (!item?.isOwner || !isPaperItem(item)) return;
            if (target.dataset.operation === 'prepare') {
                const state = target.dataset.prepared;
                if (
                    this.#view !== 'spells' ||
                    item.type !== 'spell' ||
                    (state !== '0' && state !== '1') ||
                    !canToggleSpellPreparation(
                        item,
                        !!item.getFlag('dnd5e', 'cachedFor'),
                    )
                )
                    return;
                const next = Number(state);
                if (item.system.prepared !== next)
                    await this.#updateItemState(id, item, {
                        'system.prepared': next,
                    });
            } else if (target.dataset.operation === 'equip') {
                const requested = target.dataset.equipped;
                if (
                    this.#view !== 'inventory' ||
                    !isInventoryItem(item) ||
                    (requested !== 'true' && requested !== 'false')
                )
                    return;
                await moveInventoryItem(
                    this.actor,
                    id,
                    requested === 'true' ? carriedGear.id : unpackedGear.id,
                );
            } else if (
                target.dataset.operation === 'move' &&
                this.#view === 'inventory' &&
                isInventoryItem(item)
            ) {
                await openMoveDialog(this, this.actor, item);
            } else if (target.dataset.operation === 'favorite') {
                const actor = this.actor;
                const uuid = foundry.utils.buildRelativeUuid(item, actor);
                if (actor.system.hasFavorite(uuid))
                    await actor.system.removeFavorite(uuid);
                else await actor.system.addFavorite({ id: uuid, type: 'item' });
            } else if (target.dataset.operation === 'chat') {
                await item.displayCard();
            } else if (
                (operation === 'use' || operation === 'utilize') &&
                !this.#pendingUses.has(id)
            ) {
                const activityId = target.dataset.activityId;
                const activity =
                    operation === 'utilize' &&
                    this.#view === 'character' &&
                    this.#isUtilizeView &&
                    activityId &&
                    isInventoryItem(item)
                        ? getUsableUtilizeActivity(
                              item,
                              activityId,
                              game.user.isGM,
                          )
                        : undefined;
                if (
                    operation === 'utilize' ? !activity?.use : !canUseItem(item)
                )
                    return;
                this.#pendingUses.add(id);
                try {
                    if (activity?.use)
                        await activity.use(
                            { event },
                            { options: { sheet: this } },
                        );
                    else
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

        static async #storageAction(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (this.#view !== 'inventory' || !this.#canReadStats) return;
            const { storage, operation } = target.dataset;
            if (
                operation === 'list' ||
                operation === 'containers' ||
                operation === 'select'
            ) {
                this.#showContainers = operation !== 'list';
                if (storage) this.#storageId = storage;
                const options: Partial<HandlebarsRenderOptions> = {
                    parts: ['body'],
                };
                await this.render(options);
                this.element
                    .querySelector<HTMLElement>(
                        storage
                            ? `[data-storage="${CSS.escape(storage)}"]`
                            : `[data-operation="${this.#showContainers ? 'containers' : 'list'}"]`,
                    )
                    ?.focus();
                return;
            }
            if (!this.isEditable) return;
            if (operation === 'add')
                await addInventoryContainer(this, this.actor);
            else {
                const source = storage?.startsWith('chest:')
                    ? getInventoryChest(this.actor)
                    : this.actor;
                const item =
                    source &&
                    getInventoryItem(
                        source,
                        source === this.actor ? storage : storage?.slice(6),
                    );
                if (!item) return;
                if (operation === 'rename')
                    await renameInventoryContainer(this, item);
                if (operation === 'remove')
                    await removeInventoryContainer(this, item);
            }
        }

        async #updateItemState(
            id: string,
            item: Pick<
                NonNullable<ReturnType<PaperActor['items']['get']>>,
                'update'
            >,
            patch: Record<string, unknown>,
        ): Promise<void> {
            if (this.#pendingItemUpdates.has(id)) return;
            this.#pendingItemUpdates.add(id);
            try {
                await item.update(patch);
            } finally {
                this.#pendingItemUpdates.delete(id);
            }
        }

        static async #openWorkflow(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (this.isEditable && this.#canReadStats)
                await openPaperWorkflow(
                    this,
                    this.actor,
                    target.dataset.workflow,
                );
        }

        static async #openActorConfig(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            const key = target.dataset.config;
            if (
                this.isEditable &&
                this.#canReadStats &&
                hasKey(actorConfigs, key)
            )
                await openActorConfig(
                    this,
                    this.actor,
                    actorConfigs[key],
                    key === 'movement' || key === 'senses'
                        ? { type: key }
                        : undefined,
                );
        }

        static async #addItem(
            this: PaperCharacterSheet,
            event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (!this.isEditable || !this.#canReadStats) return;
            const panel = target.dataset.workflow;
            if (
                panel === 'inventory' ||
                panel === 'spells' ||
                panel === 'features'
            )
                await openItemAcquisition(
                    this,
                    this.actor,
                    panel,
                    event,
                    target,
                );
        }

        static async #manageCurrency(this: PaperCharacterSheet): Promise<void> {
            if (this.isEditable && this.#canReadStats)
                await openCurrencyManager(this, this.actor);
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
            makeDefault: true,
            canBeDefault: true,
        },
    );
}
