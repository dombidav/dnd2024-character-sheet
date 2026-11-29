import { type ApplicationRenderOptions } from '@client/applications/_types.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';
import { hasKey } from './paper-sheet-data.ts';
import {
    type PaperCompendiumBrowserClass,
    type PaperNativeSheet,
    type PaperNativeSheetClass,
    type PaperWorkflow,
} from './paper-sheet-native.types.js';
import { type PaperActor, type PaperDialogHost } from './paper-sheet.types.js';

const labels = {
    inventory: 'Manage inventory',
    spells: 'Manage spellbook',
    features: 'Manage character advancement',
    details: 'Edit traits and proficiencies',
    effects: 'Manage effects',
    biography: 'Edit biography',
    specialTraits: 'Special traits',
    abilityScores: 'Ability and saving throw settings',
    sidebar: 'Favorites',
    header: 'Experience and character level',
    bastion: 'Bastion',
    renown: 'Renown',
} satisfies Record<PaperWorkflow, string>;

function getApplications(): object | undefined {
    // D&D 5e exposes its public application classes here during system initialization.
    const system: unknown = Reflect.get(globalThis, 'dnd5e');
    if (!system || typeof system !== 'object' || !('applications' in system))
        return;
    const apps = system.applications;
    if (apps && typeof apps === 'object') return apps;
}

function getActorApps(): object | undefined {
    const apps = getApplications();
    if (apps && 'actor' in apps && apps.actor && typeof apps.actor === 'object')
        return apps.actor;
}

function getCharacterSheet(): PaperNativeSheetClass | undefined {
    const apps = getActorApps();
    if (
        !apps ||
        !('CharacterActorSheet' in apps) ||
        typeof apps.CharacterActorSheet !== 'function'
    )
        return;
    // The D&D system ships JS; this subclass uses the 6.0.6/6.1.1 native sheet contract.
    return apps.CharacterActorSheet as unknown as PaperNativeSheetClass;
}

export function getWorkflowAvailability(actor: PaperActor) {
    const Sheet = getCharacterSheet();
    return {
        hasBastion: Sheet?.hasBastion?.(actor) ?? false,
        hasRenown: Sheet?.hasRenown?.(actor) ?? false,
    };
}

let workflowClass: ReturnType<typeof makeWorkflowClass> | undefined;
const windows = new WeakMap<
    PaperDialogHost,
    InstanceType<ReturnType<typeof makeWorkflowClass>>
>();
const opening = new WeakSet<PaperDialogHost>();
const acquiring = new WeakSet<PaperDialogHost>();

function makeWorkflowClass(Base: PaperNativeSheetClass) {
    return class PaperWorkflowWindow extends Base {
        static override DEFAULT_OPTIONS = {
            classes: ['paper-workflow'],
            sheetConfig: false,
        };

        constructor(
            readonly paperActor: PaperActor,
            readonly panel: PaperWorkflow,
            readonly actionHost?: PaperDialogHost,
        ) {
            super({
                document: paperActor,
                position: { width: 760, height: 620 },
            });
            this.tabGroups.primary = panel;
        }

        override _renderChild(
            app: ApplicationV2,
            options?: Partial<ApplicationRenderOptions>,
        ): Promise<unknown> {
            return this.actionHost
                ? this.actionHost._renderChild(app, options)
                : super._renderChild(app, options);
        }

        override get title(): string {
            return `${this.paperActor?.name ?? ''} — ${labels[this.panel]}`;
        }

        override _configureRenderParts(options: HandlebarsRenderOptions) {
            // Keep only the requested native workflow. Its own actions, forms and drop handling remain active.
            const keys = [this.panel, 'warnings'];
            // Native container and favorite context menus resolve through the shared Features inventory component.
            if (
                ['inventory', 'sidebar', 'details', 'bastion'].includes(
                    this.panel,
                )
            )
                keys.push('features');
            const parts = super._configureRenderParts({
                ...options,
                parts: keys,
            });
            return Object.fromEntries(
                Object.entries(parts).filter(([key]) => keys.includes(key)),
            );
        }

        override _renderAttunement(
            context: object,
            options: ApplicationRenderOptions,
        ): void {
            if (this.panel === 'inventory')
                super._renderAttunement(context, options);
        }

        override _renderSpellbook(
            context: object,
            options: ApplicationRenderOptions,
        ): void {
            if (this.panel === 'spells')
                super._renderSpellbook(context, options);
        }

        protected override async _onRender(
            context: object,
            options: ApplicationRenderOptions,
        ): Promise<void> {
            await super._onRender(context, options);
            this.element.dataset.paperWorkflow = this.panel;
        }

        protected override _onPosition(): void {
            // Auxiliary editor resizing must not write to the native character sheet's saved dimensions.
        }
    };
}

function newNativeWorkflow(
    actor: PaperActor,
    panel: PaperWorkflow,
    actionHost?: PaperDialogHost,
) {
    const Base = getCharacterSheet();
    if (!Base) return;
    workflowClass ??= makeWorkflowClass(Base);
    return new workflowClass(actor, panel, actionHost);
}

export async function openItemAcquisition(
    host: PaperDialogHost,
    actor: PaperActor,
    panel: 'inventory' | 'spells' | 'features',
    event: PointerEvent,
    target: HTMLElement,
): Promise<void> {
    if (!actor.isOwner || acquiring.has(host)) return;
    const sheet = newNativeWorkflow(actor, panel, host);
    if (!sheet) return;
    acquiring.add(host);
    const dialog = new foundry.applications.api.DialogV2({
        window: { title: panel === 'spells' ? 'Add a spell' : 'Add an item' },
        content:
            '<p>Choose an entry from a compendium or create an original item.</p>',
        buttons: [
            {
                action: 'browse',
                label: 'Browse compendium',
                default: true,
                callback: () => browseForItem(host, sheet, actor, panel, event),
            },
            {
                action: 'create',
                label: 'Create new',
                callback: () => sheet._addDocument(event, target),
            },
            { action: 'cancel', label: 'Cancel' },
        ],
    });
    dialog.addEventListener('close', () => acquiring.delete(host), {
        once: true,
    });
    try {
        await host._renderChild(dialog);
    } catch (error) {
        acquiring.delete(host);
        throw error;
    }
}

async function browseForItem(
    host: PaperDialogHost,
    sheet: PaperNativeSheet,
    actor: PaperActor,
    panel: string,
    event: PointerEvent,
): Promise<void> {
    const apps = getApplications();
    const Browser: unknown = apps && Reflect.get(apps, 'CompendiumBrowser');
    if (
        typeof Browser !== 'function' ||
        !(Browser.prototype instanceof foundry.applications.api.ApplicationV2)
    )
        return;
    const types = new Set(sheet._addDocumentItemTypes(panel));
    const Constructor = Browser as PaperCompendiumBrowserClass;
    const picker = new Constructor({
        filters: { locked: { types } },
        selection: { min: 1, max: 1 },
    });
    const closed = new Promise<void>((resolve) =>
        picker.addEventListener('close', () => resolve(), { once: true }),
    );
    let uuid: string | undefined;
    const hook = 'dnd5e.compendiumBrowserSelection';
    const subscription = Hooks.on(
        hook,
        (source: unknown, selected: unknown) => {
            if (source !== picker || !(selected instanceof Set)) return;
            const candidate: unknown = selected.values().next().value;
            if (typeof candidate === 'string') uuid = candidate;
        },
    );
    try {
        await host._renderChild(picker);
        await closed;
    } finally {
        Hooks.off(hook, subscription);
    }
    if (!uuid || !actor.isOwner) return;
    const item = await foundry.utils.fromUuid(uuid);
    if (!(item instanceof Item) || !types.has(item.type)) return;
    await sheet._onDropCreateItems(event, [item], { behavior: 'copy' });
}

export async function dropPaperItem(
    host: PaperDialogHost,
    actor: PaperActor,
    panel: 'inventory' | 'spells' | 'features',
    event: DragEvent,
): Promise<void> {
    if (!actor.isOwner) return;
    const sheet = newNativeWorkflow(actor, panel, host);
    if (sheet) await sheet._onDrop(event);
}

export async function openCurrencyManager(
    host: PaperDialogHost,
    actor: PaperActor,
): Promise<void> {
    const apps = getApplications();
    if (!actor.isOwner || !apps) return;
    const Config: unknown = Reflect.get(apps, 'CurrencyManager');
    if (
        typeof Config !== 'function' ||
        !(Config.prototype instanceof foundry.applications.api.ApplicationV2)
    )
        return;
    const Constructor = Config as new (options: {
        document: PaperActor;
    }) => ApplicationV2;
    await host._renderChild(new Constructor({ document: actor }));
}

export async function openPaperWorkflow(
    host: PaperDialogHost,
    actor: PaperActor,
    panel: string | undefined,
): Promise<void> {
    if (!hasKey(labels, panel) || !actor.isOwner || opening.has(host)) return;
    const Base = getCharacterSheet();
    if (!Base) return;
    if (panel === 'bastion' && !Base.hasBastion?.(actor)) return;
    if (panel === 'renown' && !Base.hasRenown?.(actor)) return;
    const prior = windows.get(host);
    if (prior?.panel === panel && prior.rendered) {
        prior.bringToFront();
        return;
    }
    opening.add(host);
    try {
        if (prior?.rendered) await prior.close();
        workflowClass ??= makeWorkflowClass(Base);
        const window = new workflowClass(actor, panel);
        windows.set(host, window);
        window.addEventListener(
            'close',
            () => {
                if (windows.get(host) === window) windows.delete(host);
            },
            { once: true },
        );
        const shouldStartInPlay = panel === 'spells' || panel === 'sidebar';
        const renderOptions = {
            force: true,
            mode: shouldStartInPlay ? Base.MODES.PLAY : Base.MODES.EDIT,
        };
        await host._renderChild(window, renderOptions);
    } finally {
        opening.delete(host);
    }
}

export async function openActorConfig(
    host: PaperDialogHost,
    actor: PaperActor,
    name: string,
    options: object = {},
): Promise<void> {
    const apps = getApplications();
    const shared = apps && 'shared' in apps && apps.shared;
    const classes =
        name === 'MovementSensesConfig' && shared && typeof shared === 'object'
            ? shared
            : getActorApps();
    if (!actor.isOwner || !classes) return;
    const Config: unknown = Reflect.get(classes, name);
    if (
        typeof Config !== 'function' ||
        !(Config.prototype instanceof foundry.applications.api.ApplicationV2)
    )
        return;
    // Verified configuration sheets accept a document and workflow-specific options.
    const Constructor = Config as new (options: {
        document: PaperActor;
    }) => ApplicationV2;
    await host._renderChild(new Constructor({ ...options, document: actor }));
}
