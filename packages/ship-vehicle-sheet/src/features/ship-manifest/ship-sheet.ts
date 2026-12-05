import { type ApplicationRenderContext } from '@client/applications/_types.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { commitShipChange, readReceipts } from './ship-commit.ts';
import {
    addShipNote,
    editShipDetails,
    editShipRow,
    isShipSection,
    removeShipRow,
    useBattleStations,
} from './ship-editor.ts';
import { getShipState, SHIP_SUBTYPE } from './ship-model.ts';
import {
    CARGO_CATEGORIES,
    crewTotals,
    formatDate,
    formatKg,
    loadTotals,
    logPage,
    stationContext,
} from './ship-state.ts';
import {
    type ShipChange,
    type ShipState,
    type ShipView,
} from './ship.types.js';

const views = [
    { key: 'overview', label: 'Overview' },
    { key: 'crew', label: 'Crew' },
    { key: 'cargo', label: 'Cargo & Passengers' },
    { key: 'log', label: 'Log' },
] as const;
const shipRenderSummary = Symbol('ship render summary');
const scopes = [
    { value: 'ship', label: 'Ship' },
    { value: 'crew', label: 'Crew' },
    { value: 'cargo', label: 'Cargo & Passengers' },
    { value: 'note', label: 'Note' },
] as const;
const collator = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: 'base',
});

function getLoadContext(ship: ShipState) {
    const load = loadTotals(ship);
    return {
        ...load,
        totalKg: formatKg(load.total),
        cargoKg: formatKg(load.goods),
        peopleKg: formatKg(load.people),
        mountedKg: formatKg(load.mounted),
        capacity: ship.capacityKg ? formatKg(ship.capacityKg) : '—',
    };
}

function dateBoundary(value: string, isEnd = false): number {
    if (!value) return 0;
    const date = new Date(`${value}T00:00:00`);
    if (isEnd) date.setDate(date.getDate() + 1);
    return date.getTime() || 0;
}

function getRenderSummary(ship: ShipState) {
    return { crew: crewTotals(ship), load: getLoadContext(ship) };
}

export function registerShipSheet(): void {
    const { ApplicationV2, HandlebarsApplicationMixin } =
        foundry.applications.api;
    const { ActorSheetV2 } = foundry.applications.sheets;
    const path = `modules/${MODULE_ID}/templates`;

    class ShipManifestSheet extends HandlebarsApplicationMixin(
        ActorSheetV2<foundry.documents.Actor>,
    ) {
        static override DEFAULT_OPTIONS = {
            classes: ['ship-manifest'],
            tag: 'section',
            window: { resizable: true },
            position: { width: 930, height: 690 },
            viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
            sheetConfig: true,
            actions: {
                shipView: ShipManifestSheet.#selectView,
                shipMode: ShipManifestSheet.#toggleMode,
                shipTheme: ShipManifestSheet.#toggleTheme,
                shipEdit: ShipManifestSheet.#edit,
                shipRemove: ShipManifestSheet.#remove,
                shipActor: ShipManifestSheet.#openActor,
                shipFilter: ShipManifestSheet.#filter,
                shipClear: ShipManifestSheet.#clear,
                shipPage: ShipManifestSheet.#page,
            },
        };

        static override PARTS = {
            summary: { template: `${path}/summary.hbs` },
            navigation: { template: `${path}/navigation.hbs` },
            body: { template: `${path}/body.hbs`, scrollable: [''] },
        };

        #view: ShipView = 'overview';
        #isEditing = false;
        #isDark: boolean | undefined;
        #isBusy = false;
        #cargoFilter = { text: '', category: '' };
        #logFilter = { text: '', scope: '', user: '', since: '', until: '' };
        #logPageIndex = 0;

        protected override async _preparePartContext(
            id: string,
            context: ApplicationRenderContext,
            options: HandlebarsRenderOptions,
        ) {
            const base = await super._preparePartContext(id, context, options);
            const ship = getShipState(this.actor);
            const canEditShip = this.#canEditShip;
            const common = {
                ...base,
                canEditShip,
                isEditing: canEditShip && this.#isEditing,
            };
            // Foundry shares this context across the parts of a single render.
            const shared = context as ApplicationRenderContext & {
                [shipRenderSummary]?: ReturnType<typeof getRenderSummary>;
            };
            if (id === 'summary')
                return {
                    ...common,
                    ...(shared[shipRenderSummary] ??= getRenderSummary(ship)),
                    name: this.actor.name,
                    image: this.actor.img,
                    isUnlinkedToken: this.actor.isToken,
                    kind: ship.kind,
                    captain: ship.captain,
                    quality: ship.baseQuality,
                };
            if (id === 'navigation')
                return {
                    ...common,
                    isDark: this.#darkTheme,
                    shipTabs: views.map((tab) => ({
                        ...tab,
                        isActive: tab.key === this.#view,
                    })),
                };
            if (this.#view === 'overview') {
                const summary = (shared[shipRenderSummary] ??=
                    getRenderSummary(ship));
                return {
                    ...common,
                    ...summary,
                    isOverview: true,
                    components: ship.components.map((row) => ({
                        ...row,
                        canRemove: !['hull', 'sails', 'helm'].includes(row.id),
                        hasMax: row.maxHp > 0,
                    })),
                    stations: stationContext(ship, summary.crew.isOverAssigned),
                    recent: ship.recent.map((event) => ({
                        ...event,
                        date: formatDate(event.at),
                    })),
                };
            }
            if (this.#view === 'crew') {
                const crew =
                    shared[shipRenderSummary]?.crew ?? crewTotals(ship);
                const labels = new Map(
                    ship.stations.map((station) => [station.id, station.name]),
                );
                return {
                    ...common,
                    crew,
                    isCrew: true,
                    sailors: ship.sailors.map((row) => ({
                        ...row,
                        active: row.count - row.incapacitated,
                    })),
                    officers: ship.officers.map((row) => {
                        const actor = row.actorId
                            ? game.actors.get(row.actorId)
                            : undefined;
                        return {
                            ...row,
                            station: labels.get(row.stationId),
                            canOpen:
                                actor?.testUserPermission(
                                    game.user,
                                    'OBSERVER',
                                ) ?? false,
                        };
                    }),
                    stations: stationContext(ship, crew.isOverAssigned),
                };
            }
            if (this.#view === 'cargo') {
                const { text, category } = this.#cargoFilter;
                const needle = text.trim().toLowerCase();
                const cargo = ship.cargo
                    .filter(
                        (row) =>
                            (!category || category === row.category) &&
                            (!needle ||
                                row.name.toLowerCase().includes(needle)),
                    )
                    .sort((a, b) => collator.compare(a.name, b.name));
                return {
                    ...common,
                    load:
                        shared[shipRenderSummary]?.load ?? getLoadContext(ship),
                    isCargo: true,
                    cargoFilter: this.#cargoFilter,
                    categories: CARGO_CATEGORIES.map((value) => ({
                        value,
                        isSelected: value === category,
                    })),
                    cargo: cargo.map((row) => ({
                        ...row,
                        totalKg: formatKg(row.quantity * row.kgPerUnit),
                    })),
                    passengers: ship.passengers,
                };
            }
            const filter = this.#logFilter;
            return {
                ...common,
                isLog: true,
                logFilter: filter,
                log: logPage(
                    readReceipts(this.actor),
                    {
                        ...filter,
                        since: dateBoundary(filter.since),
                        until: dateBoundary(filter.until, true),
                    },
                    this.#logPageIndex,
                ),
                scopes: scopes.map((scope) => ({
                    ...scope,
                    isSelected: scope.value === filter.scope,
                })),
            };
        }

        protected override async _onRender(
            context: ApplicationRenderContext,
            options: HandlebarsRenderOptions,
        ) {
            await super._onRender(context, options);
            this.element.classList.toggle(
                'ship-manifest-dark',
                this.#darkTheme,
            );
        }

        get #darkTheme(): boolean {
            return (
                this.#isDark ??
                foundry.applications.apps.DocumentSheetConfig.getSheetThemeForDocument(
                    this.actor,
                ) === 'dark'
            );
        }

        get #canEditShip(): boolean {
            return this.isEditable && this.actor.isOwner && !this.actor.isToken;
        }

        #renderParts(parts: string[]) {
            const options: Partial<HandlebarsRenderOptions> = { parts };
            return this.render(options);
        }

        async #save(prepare: () => Promise<ShipChange | null>) {
            if (!this.#canEditShip || this.#isBusy) return;
            this.#isBusy = true;
            const revisions = { ...getShipState(this.actor).revisions };
            try {
                const change = await prepare();
                if (change && this.rendered && this.#canEditShip) {
                    await commitShipChange(
                        this.actor,
                        revisions,
                        change,
                        foundry.utils.randomID(),
                    );
                }
            } catch (error) {
                ui.notifications?.warn(
                    error instanceof Error
                        ? error.message
                        : 'The ship could not be updated.',
                );
            } finally {
                this.#isBusy = false;
            }
        }

        static #selectView(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const view = views.find(
                (tab) => tab.key === target.dataset.view,
            )?.key;
            if (!view || view === this.#view) return;
            this.#view = view;
            return this.#renderParts(['navigation', 'body']);
        }

        static #toggleMode(this: ShipManifestSheet) {
            if (!this.#canEditShip || this.#isBusy) return;
            this.#isEditing = !this.#isEditing;
            return this.#renderParts(['navigation', 'body']);
        }

        static #toggleTheme(this: ShipManifestSheet) {
            this.#isDark = !this.#darkTheme;
            return this.#renderParts(['navigation']);
        }

        static #edit(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const { kind, section, row } = target.dataset;
            const doc = this.element.ownerDocument;
            if (kind === 'details' && this.#isEditing)
                return this.#save(() => editShipDetails(this.actor, doc));
            if (kind === 'note') return this.#save(() => addShipNote(doc));
            if (kind === 'battle')
                return this.#save(() =>
                    useBattleStations(getShipState(this.actor)),
                );
            if (!isShipSection(section)) return;
            if (section === 'components' || section === 'stations') {
                if (!row && !this.#isEditing) return;
            }
            return this.#save(() =>
                editShipRow(this.actor, doc, section, row, this.#isEditing),
            );
        }

        static #remove(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const { section, row } = target.dataset;
            if (!this.#isEditing || !isShipSection(section) || !row) return;
            return this.#save(() =>
                removeShipRow(
                    this.actor,
                    this.element.ownerDocument,
                    section,
                    row,
                ),
            );
        }

        static #openActor(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const id = target.dataset.actor;
            const actor = id ? game.actors.get(id) : undefined;
            if (!actor?.testUserPermission(game.user, 'OBSERVER')) return;
            const sheet = actor.sheet;
            if (sheet instanceof ApplicationV2)
                void sheet.render({ force: true });
            else sheet?.render(true);
        }

        static #filter(this: ShipManifestSheet) {
            const value = (name: string) =>
                this.element.querySelector<
                    HTMLInputElement | HTMLSelectElement
                >(`[name="${name}"]`)?.value ?? '';
            if (this.#view === 'cargo') {
                this.#cargoFilter = {
                    text: value('cargo-text'),
                    category: value('cargo-category'),
                };
            } else if (this.#view === 'log') {
                this.#logPageIndex = 0;
                this.#logFilter = {
                    text: value('log-text'),
                    scope: value('log-scope'),
                    user: value('log-user'),
                    since: value('log-since'),
                    until: value('log-until'),
                };
            }
            return this.#renderParts(['body']);
        }

        static #clear(this: ShipManifestSheet) {
            if (this.#view === 'cargo')
                this.#cargoFilter = { text: '', category: '' };
            if (this.#view === 'log') {
                this.#logFilter = {
                    text: '',
                    scope: '',
                    user: '',
                    since: '',
                    until: '',
                };
                this.#logPageIndex = 0;
            }
            return this.#renderParts(['body']);
        }

        static #page(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            if (this.#view !== 'log') return;
            this.#logPageIndex = Math.max(
                0,
                this.#logPageIndex + (target.dataset.dir === 'next' ? 1 : -1),
            );
            return this.#renderParts(['body']);
        }
    }

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        Actor,
        MODULE_ID,
        ShipManifestSheet,
        {
            label: 'Ship Manifest',
            types: [SHIP_SUBTYPE],
            makeDefault: true,
            canBeDefault: true,
        },
    );
}
