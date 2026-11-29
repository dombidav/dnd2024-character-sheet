import { ResourceUtils } from '@template/dnd5e-core';
import {
    type ApplicationClosingOptions,
    type ApplicationRenderContext,
    type ApplicationRenderOptions,
} from '@client/applications/_types.mjs';
import { type ApplicationV2 as FoundryApplication } from '@client/applications/api/_module.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { type FilePickerConfiguration } from '@client/applications/apps/file-picker.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { settings } from '../../settings.ts';
import { openStatEditor } from './paper-sheet-stats.ts';
import { getInventoryChest, subscribeToChest } from './paper-sheet-chest.ts';
import {
    addInventoryContainer,
    carriedGear,
    chestStorage,
    getInventoryItem,
    getInventoryLocation,
    getOriginalContainerName,
    getStorageLocations,
    getStorageLocationId,
    isInventoryItem,
    isReadied,
    moveInventoryItem,
    openMoveDialog,
    removeInventoryContainer,
    renameInventoryContainer,
    unpackedGear,
} from './paper-sheet-inventory.ts';
import {
    dropPaperItem,
    getWorkflowAvailability,
    openActorConfig,
    openCurrencyManager,
    openItemAcquisition,
    openPaperWorkflow,
} from './paper-sheet-native.ts';
import {
    ABILITIES,
    FIELD_PATHS,
    SKILLS,
    VIEWS,
    canToggleSpellPreparation,
    canUseItem,
    getAbilityScore,
    getActivityLabels,
    getCharacterIdentity,
    getFieldValue,
    getItemPreview,
    getPreparedChecks,
    getPreparationPools,
    getSpellPreparation,
    hasKey,
    isCombatItem,
    isPaperItem,
    parseFieldValue,
    parseHitPoints,
    signed,
} from './paper-sheet-data.ts';
import {
    type NativeChildRenderer,
    type PaperActor,
    type PaperDraft,
    type PaperField,
    type PaperItem,
    type PaperItemRow,
    type PaperPartState,
    type PaperView,
    type TokenizerApi,
} from './paper-sheet.types.js';

const template = `modules/${MODULE_ID}/templates`;
const identityTypes = new Set(['class', 'subclass', 'race', 'background']);
const fields = 'input[data-paper-field]';
const viewLinks = Object.entries(VIEWS);
const actorConfigs = {
    slots: 'SpellSlotsConfig',
    hp: 'HitPointsConfig',
    hitDice: 'HitDiceConfig',
    death: 'DeathConfig',
    concentration: 'ConcentrationConfig',
    movement: 'MovementSensesConfig',
    senses: 'MovementSensesConfig',
};

function isInput(target: EventTarget | null): target is HTMLInputElement {
    // A popped-out application's elements can have been created in another window.
    return (
        target !== null && 'nodeName' in target && target.nodeName === 'INPUT'
    );
}

function hasChildRenderer(app: object): app is NativeChildRenderer {
    return 'renderChild' in app && typeof app.renderChild === 'function';
}

function hasTokenizer(api: unknown): api is TokenizerApi {
    return (
        api !== null &&
        typeof api === 'object' &&
        'openEditor' in api &&
        typeof api.openEditor === 'function'
    );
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
        #isEditing = false;
        #showContainers = false;
        #storageId = carriedGear.id;
        #unsubscribeChest?: () => void;
        #scroll = new Map<PaperView, number>();
        #sections = new Map<string, boolean>();
        #pendingFields = new Set<PaperField>();
        #pendingUses = new Set<string>();
        #pendingItemUpdates = new Set<string>();
        #replacedHpInputs = new WeakSet<HTMLInputElement>();
        #search = {
            actions: '',
            'class-features': '',
            spells: '',
            inventory: '',
        };
        #previews = new WeakMap<PaperItem, { source: string; text: string }>();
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
                const hp = ResourceUtils.getHitPoints(actor);
                const artwork = await actor.getPreferredArtwork();
                return {
                    ...identity,
                    ...getCharacterIdentity(actor),
                    img: artwork.src,
                    isVideo: artwork.isVideo,
                    isToken: artwork.isToken,
                    isEditing: canEdit && this.#isEditing,
                    hp,
                    hpProgressMax: hp.max || 1,
                    ac: actor.system.attributes.ac.value,
                    level: actor.system.details.level,
                };
            }
            if (partId === 'navigation') {
                return {
                    ...base,
                    canReadStats,
                    canEdit,
                    isEditing: this.#isEditing,
                    isDark: this.#theme === 'dark',
                    views: viewLinks.map(([id, label]) => ({
                        id,
                        label,
                        isActive: id === this.#view,
                    })),
                };
            }
            if (!canReadStats) return { ...base, canReadStats };

            const view = this.#view;
            const rows: PaperItemRow[] = [];
            const actions: PaperItemRow[] = [];
            const classFeatures: PaperItemRow[] = [];
            const speciesTraits: PaperItemRow[] = [];
            const feats: PaperItemRow[] = [];
            const isGM = game.user.isGM;
            const chest =
                view === 'inventory' ? getInventoryChest(actor) : undefined;
            const locations =
                view === 'inventory'
                    ? await getStorageLocations(actor, chest)
                    : [];
            const locationById = new Map(
                locations.map((location) => [location.id, location]),
            );
            for (const item of actor.items) {
                if (!isPaperItem(item)) continue;
                const isInView =
                    view === 'character'
                        ? item.type === 'feat' || isCombatItem(item.type, item)
                        : view === 'spells'
                          ? item.type === 'spell'
                          : view === 'inventory'
                            ? isInventoryItem(item)
                            : identityTypes.has(item.type);
                if (!isInView) continue;
                const level = item.system.level;
                const quantity = item.system.quantity;
                const subtype = item.system.type?.value;
                const isAction = view === 'character' && item.type !== 'feat';
                const location =
                    view === 'inventory'
                        ? locationById.get(getInventoryLocation(item, actor))
                        : undefined;
                const canEquip = view === 'inventory';
                const preparation =
                    view === 'spells' ? getSpellPreparation(item) : undefined;
                const row: PaperItemRow = {
                    id: item.id,
                    name: item.name,
                    img: item.img,
                    subtitle:
                        item.type === 'spell'
                            ? level
                                ? `Level ${level}`
                                : view === 'spells'
                                  ? ''
                                  : 'Cantrip'
                            : typeof quantity === 'number' &&
                                view === 'inventory'
                              ? `${item.type} · ×${quantity}`
                              : item.type,
                    level,
                    canUse: canEdit && view !== 'details' && canUseItem(item),
                    canEdit: canEdit && item.isOwner,
                    preparation,
                    canTogglePreparation:
                        view === 'spells' &&
                        canEdit &&
                        item.isOwner &&
                        canToggleSpellPreparation(
                            item,
                            !!item.getFlag('dnd5e', 'cachedFor'),
                        ),
                    isPrepared:
                        preparation === 'Prepared' ||
                        preparation === 'Always prepared',
                    canEquip,
                    canMove: canEquip && canEdit && item.isOwner,
                    locationId: location?.id,
                    locationName: location?.name,
                    originalName:
                        canEquip && item.type === 'container'
                            ? getOriginalContainerName(item)
                            : undefined,
                    isContainer:
                        view === 'inventory' && item.type === 'container',
                    canDrag: canEdit && item.isOwner,
                    isFavorite:
                        canEdit &&
                        item.isOwner &&
                        actor.system.hasFavorite(
                            foundry.utils.buildRelativeUuid(item, actor),
                        ),
                    isEquipped:
                        canEquip &&
                        location?.id === carriedGear.id &&
                        isReadied(item),
                    preview: getItemPreview(item, isGM, this.#previews),
                    activityLabels:
                        isAction && (item.system.identified !== false || isGM)
                            ? getActivityLabels(item)
                            : undefined,
                };
                if (view !== 'character') rows.push(row);
                else if (item.type !== 'feat') actions.push(row);
                else if (subtype === 'class') classFeatures.push(row);
                else if (subtype === 'race') speciesTraits.push(row);
                else feats.push(row);
            }
            if (chest) {
                for (const item of chest.items) {
                    if (!isInventoryItem(item)) continue;
                    const id = getStorageLocationId(item, chest, true);
                    const location = locationById.get(id);
                    const canManage = canEdit && item.isOwner;
                    rows.push({
                        id: item.id,
                        name: item.name,
                        img: item.img,
                        subtitle: `${item.type} · ×${item.system.quantity ?? 1}`,
                        canEdit: canManage,
                        canDrag: canManage,
                        canMove: canManage,
                        canUse: false,
                        isStored: true,
                        isContainer: item.type === 'container',
                        originalName: getOriginalContainerName(item),
                        locationId: id,
                        locationName:
                            id === chestStorage.id
                                ? 'Chest'
                                : `${location?.name ?? 'Container'} · Chest`,
                        preview: getItemPreview(item, isGM, this.#previews),
                    });
                }
            }
            if (view === 'spells')
                rows.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
            const common = {
                ...base,
                view,
                canReadStats,
                canEdit,
                isEditing: canEdit && this.#isEditing,
                rows,
                search: this.#search,
                isCharacter: view === 'character',
                isSpells: view === 'spells',
                isInventory: view === 'inventory',
                title: VIEWS[view],
            };
            const { attributes, details } = actor.system;
            if (view === 'character')
                return {
                    ...common,
                    actions,
                    classFeatures,
                    speciesTraits,
                    feats,
                    abilityColumns: getPreparedChecks(actor, common.isEditing),
                    initiative: signed(attributes.init.total),
                    speed: attributes.movement.speeds.walk,
                    speedUnits: attributes.movement.units,
                    proficiency: signed(attributes.prof),
                    passivePerception: actor.system.skills.prc.passive,
                    hasInspiration: attributes.inspiration,
                    isPolymorphed: actor.isPolymorphed,
                    hasConcentration:
                        (actor.concentration?.effects.size ?? 0) > 0,
                    hitDice: attributes.hd,
                    death: attributes.death,
                    effects: actor.appliedEffects.map((effect) => effect.name),
                };
            if (view === 'spells')
                return {
                    ...common,
                    spell: attributes.spell,
                    preparationPools: getPreparationPools(actor),
                    slots: ResourceUtils.getSpellSlots(actor).map((slot) => ({
                        ...slot,
                        isPact: slot.key === 'pact',
                    })),
                };
            if (view === 'inventory') {
                const selectedStorage =
                    locationById.get(this.#storageId) ?? carriedGear;
                return {
                    ...common,
                    showContainers: this.#showContainers,
                    locations: locations.map(
                        ({ id, name, capacity, originalName }) => ({
                            id,
                            name,
                            capacity,
                            originalName,
                            isSelected: id === selectedStorage.id,
                        }),
                    ),
                    storagePanels: [
                        carriedGear,
                        ...(selectedStorage.id === carriedGear.id
                            ? []
                            : [selectedStorage]),
                    ].map(({ id, name, originalName, capacity, item }) => ({
                        id,
                        name,
                        originalName,
                        capacity,
                        canManage: canEdit && item?.isOwner,
                        rows: rows.filter((row) => row.locationId === id),
                    })),
                    encumbrance: attributes.encumbrance,
                    coins: Object.entries(actor.system.currency).map(
                        ([key, count]) => ({ key: key.toUpperCase(), count }),
                    ),
                };
            }
            const biography = details.biography.value
                ? await foundry.applications.ux.TextEditor.implementation.enrichHTML(
                      details.biography.value,
                      {
                          secrets: actor.isOwner,
                          relativeTo: actor,
                      },
                  )
                : '';
            const levelingMode: unknown = game.settings.get(
                'dnd5e',
                'levelingMode',
            );
            return {
                ...common,
                ...(canEdit ? getWorkflowAvailability(actor) : {}),
                img: actor.img,
                appearance: details.appearance,
                alignment: details.alignment,
                biography,
                hasExperience:
                    typeof levelingMode === 'string' && levelingMode !== 'noxp',
            };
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
                event.target &&
                'closest' in event.target
            ) {
                const target = (event.target as Element).closest<HTMLElement>(
                    '[data-paper-destination]',
                );
                if (target?.dataset.paperDestination) {
                    const data =
                        foundry.applications.ux.TextEditor.implementation.getDragEventData(
                            event,
                        );
                    const uuid = data.uuid;
                    const destination = target.dataset.paperDestination;
                    if (data.type === 'Item' && typeof uuid === 'string') {
                        const chest = getInventoryChest(this.actor);
                        const source = uuid.startsWith(
                            `${this.actor.uuid}.Item.`,
                        )
                            ? this.actor
                            : chest && uuid.startsWith(`${chest.uuid}.Item.`)
                              ? chest
                              : undefined;
                        if (source) {
                            const id = uuid.slice(source.uuid.length + 6);
                            await moveInventoryItem(
                                this.actor,
                                id,
                                destination,
                                undefined,
                                source,
                            );
                            return;
                        }
                    }
                    if (
                        destination === chestStorage.id ||
                        destination.startsWith('chest:')
                    )
                        return;
                }
            }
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
                event.target &&
                'closest' in event.target
            ) {
                const row = (event.target as Element).closest<HTMLElement>(
                    '[data-item-id]',
                );
                const source =
                    row?.dataset.paperStored === 'true'
                        ? getInventoryChest(this.actor)
                        : this.actor;
                const item =
                    source && getInventoryItem(source, row?.dataset.itemId);
                if (item?.isOwner && event.dataTransfer) {
                    event.dataTransfer.setData(
                        'text/plain',
                        JSON.stringify(item.toDragData()),
                    );
                    return;
                }
            }
            await super._onDragStart(event);
        }

        protected override _attachPartListeners(
            partId: string,
            html: HTMLElement,
            options: HandlebarsRenderOptions,
        ): void {
            super._attachPartListeners(partId, html, options);
            if (partId === 'body') {
                const view = html.dataset.paperView;
                if (
                    view === 'character' &&
                    this.#isEditing &&
                    this.isEditable
                ) {
                    html.addEventListener('change', (event) => {
                        if (isInput(event.target))
                            void this.#commitAbility(event.target);
                    });
                    html.addEventListener('keydown', (event) => {
                        if (
                            event.key !== 'Enter' ||
                            !isInput(event.target) ||
                            !event.target.dataset.paperAbility
                        )
                            return;
                        event.preventDefault();
                        event.target.blur();
                    });
                }
                for (const search of html.querySelectorAll<HTMLInputElement>(
                    'input[data-paper-search]',
                )) {
                    const key = search.dataset.paperSearch;
                    const panel = search.closest('[data-section]');
                    if (!panel || !hasKey(this.#search, key)) continue;
                    const rows = Array.from(
                        panel.querySelectorAll<HTMLElement>(
                            '[data-paper-item]',
                        ),
                        (element) => ({
                            element,
                            name: (
                                element.dataset.paperItem ?? ''
                            ).toLocaleLowerCase(),
                        }),
                    );
                    const empty = panel.querySelector<HTMLElement>(
                        '[data-paper-no-matches]',
                    );
                    const filter = () => {
                        this.#search[key] = search.value;
                        const query = search.value.trim().toLocaleLowerCase();
                        let hasMatch = false;
                        for (const { element, name } of rows) {
                            const isMatch = name.includes(query);
                            if (element.hidden === isMatch)
                                element.hidden = !isMatch;
                            hasMatch ||= isMatch;
                        }
                        if (empty) empty.hidden = hasMatch;
                    };
                    search.addEventListener('input', filter);
                    if (search.value) filter();
                }
                return;
            }
            if (partId !== 'summary') return;
            // The part owns these listeners. Replacing it releases them with its DOM.
            html.addEventListener('change', (event) => {
                const input = event.target;
                if (isInput(input) && input.dataset.paperField !== 'hp')
                    void this.#commitField(input);
            });
            html.addEventListener(
                'blur',
                (event) => {
                    const input = event.target;
                    if (
                        isInput(input) &&
                        input.dataset.paperField === 'hp' &&
                        !this.#replacedHpInputs.has(input)
                    ) {
                        void this.#commitField(input);
                    }
                },
                true,
            );
            html.addEventListener('keydown', (event) => {
                const input = event.target;
                if (
                    event.key !== 'Enter' ||
                    !isInput(input) ||
                    !input.matches(fields)
                )
                    return;
                event.preventDefault();
                if (input.dataset.paperField !== 'hp')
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
                    if (isFocused && input.dataset.paperField === 'hp')
                        this.#replacedHpInputs.add(input);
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
            this.#unsubscribeChest?.();
            this.#unsubscribeChest = undefined;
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
            if (base === submitted) {
                if (key === 'hp')
                    input.value = input.defaultValue = getFieldValue(
                        this.actor,
                        key,
                    );
                return;
            }
            const hp = this.actor.system.attributes.hp;
            const value =
                key === 'hp'
                    ? parseHitPoints(submitted, hp.value, hp.effectiveMax)
                    : parseFieldValue(key, submitted);
            const current = getFieldValue(this.actor, key);
            if (value === undefined || (key !== 'hp' && current !== base)) {
                input.defaultValue = current;
                input.value = current;
                ui.notifications.warn(
                    value === undefined
                        ? 'Enter a valid value.'
                        : 'This field changed on another client. Check the current value and try again.',
                );
                return;
            }
            if (String(value) === current) {
                input.value = input.defaultValue = current;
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
                parts: ['summary', 'navigation', 'body'],
            };
            await this.render(options);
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
            const actor = this.actor;
            const artwork = this.#canReadStats
                ? await actor.getPreferredArtwork()
                : null;
            const src = artwork?.src ?? actor.img;
            const { ImagePopout, FilePicker } = foundry.applications.apps;
            if (this.#isEditing && this.isEditable) {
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
                        if (!this.isEditable) return;
                        if (isToken && actor.isToken && actor.token)
                            await actor.token.update({ 'texture.src': path });
                        else
                            await actor.update({
                                [isToken
                                    ? 'prototypeToken.texture.src'
                                    : 'img']: path,
                            });
                    },
                };
                await this._renderChild(
                    new FilePicker.implementation(
                        pickerOptions as FilePickerConfiguration,
                    ),
                );
            } else if (src) {
                await this._renderChild(
                    new ImagePopout({
                        src,
                        uuid: actor.uuid,
                        window: { title: actor.name ?? '' },
                    }),
                );
            }
        }

        static async #toggleArtwork(this: PaperCharacterSheet): Promise<void> {
            if (!this.isEditable || !this.#canReadStats) return;
            const actor = this.actor;
            await actor.setFlag(
                'dnd5e',
                'showTokenPortrait',
                actor.getFlag('dnd5e', 'showTokenPortrait') !== true,
            );
        }

        static async #configureStat(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (this.#isEditing && this.isEditable)
                await openStatEditor(this, this.actor, target.dataset.stat);
        }

        async #commitAbility(input: HTMLInputElement): Promise<void> {
            const key = input.dataset.paperAbility;
            if (!this.#isEditing || !this.isEditable || !hasKey(ABILITIES, key))
                return;
            const current = getAbilityScore(this.actor, key);
            if (String(current) !== input.defaultValue) {
                input.value = input.defaultValue = String(current);
                ui.notifications.warn(
                    'The ability score changed. Check the current value and try again.',
                );
                return;
            }
            const value = input.valueAsNumber;
            if (!Number.isSafeInteger(value) || value < 0) {
                input.value = String(current);
                ui.notifications.warn('Enter a valid ability score.');
            } else if (value !== current) {
                try {
                    await this.actor.update({
                        [`system.abilities.${key}.value`]: value,
                    });
                } catch (error) {
                    input.value = String(current);
                    ui.notifications.error(
                        error instanceof Error
                            ? error.message
                            : 'Could not update the ability score.',
                    );
                }
            }
        }

        static #stepHitPoints(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): void {
            const step = target.dataset.step;
            if (
                (step !== '+1' && step !== '-1') ||
                !this.isEditable ||
                this.#pendingFields.has('hp')
            )
                return;
            const input = this.element.querySelector<HTMLInputElement>(
                'input[data-paper-field="hp"]',
            );
            if (!input) return;
            if (input.ownerDocument.activeElement === input) {
                input.blur();
                if (this.#pendingFields.has('hp')) return;
            }
            input.focus({ preventScroll: true });
            input.value = step;
            input.blur();
            target.focus({ preventScroll: true });
        }

        static async #recover(
            this: PaperCharacterSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (!this.isEditable) return;
            switch (target.dataset.operation) {
                case 'short':
                    await this.actor.shortRest();
                    break;
                case 'long':
                    await this.actor.longRest();
                    break;
                case 'inspiration':
                    await this.actor.update({
                        'system.attributes.inspiration':
                            !this.actor.system.attributes.inspiration,
                    });
                    break;
                case 'concentration':
                    await this.actor.endConcentration();
                    break;
                case 'restoreForm':
                    if (this.actor.isPolymorphed)
                        await this.actor.revertOriginalForm();
                    break;
            }
        }

        static async #roll(
            this: PaperCharacterSheet,
            event: PointerEvent,
            target: HTMLElement,
        ): Promise<void> {
            if (!this.isEditable) return;
            const key = target.dataset.key;
            const dialog = { sheet: this };
            if (target.dataset.roll === 'initiative') {
                await this.actor.rollInitiativeDialog({ event }, dialog);
            } else if (target.dataset.roll === 'concentration') {
                await this.actor.rollConcentration({ event }, dialog);
            } else if (target.dataset.roll === 'death') {
                await this.actor.rollDeathSave(
                    { event, legacy: false },
                    dialog,
                );
            } else if (target.dataset.roll === 'skill' && hasKey(SKILLS, key)) {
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
            makeDefault: false,
            canBeDefault: false,
        },
    );
}
