import { type ApplicationRenderOptions } from '@client/applications/_types.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';
import { hasKey } from './paper-sheet-data.ts';
import {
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

function makeWorkflowClass(Base: PaperNativeSheetClass) {
    return class PaperWorkflowWindow extends Base {
        static override DEFAULT_OPTIONS = {
            classes: ['paper-workflow'],
            sheetConfig: false,
        };

        constructor(
            readonly paperActor: PaperActor,
            readonly panel: PaperWorkflow,
        ) {
            super({
                document: paperActor,
                sheetConfig: false,
                position: { width: 760, height: 620 },
            });
            this.tabGroups.primary = panel;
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

export async function openPaperWorkflow(
    host: PaperDialogHost,
    actor: PaperActor,
    panel: string | undefined,
): Promise<void> {
    if (!hasKey(labels, panel) || !actor.isOwner || opening.has(host)) return;
    const Base = getCharacterSheet();
    if (!Base) return;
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
        await host._renderChild(window);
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
    const classes = getActorApps();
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
