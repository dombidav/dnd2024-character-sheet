import {
    type ApplicationClosingOptions,
    type ApplicationRenderContext,
} from '@client/applications/_types.mjs';
import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { type FilePickerConfiguration } from '@client/applications/apps/file-picker.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { changeShipCombat } from '../combat/combat-editor.ts';
import { getArmamentGroups } from '../combat/armament-state.ts';
import { changeWeaponGroup } from '../combat/armament-groups.ts';
import { attachArmamentDrag } from '../combat/armament-drag.ts';
import {
    getStoredWeapons,
    chooseWeapon,
    mountWeapon,
    receiveWeapon,
    unmountWeapon,
} from '../combat/weapon-mount.ts';
import { getOwnedWeapon, SHIP_WEAPON_TYPE } from '../combat/weapon-item.ts';
import {
    combatMovement,
    getCombat,
    isStationReady,
    shipActionLimit,
    weaponDamage,
} from '../combat/combat-state.ts';
import { changeMaintenance } from '../maintenance/maintenance-editor.ts';
import {
    crisisSeverity,
    effectiveQuality,
    fireCrew,
    getMaintenance,
} from '../maintenance/maintenance-state.ts';
import {
    addShipFood,
    adjustShipFood,
    settleShipRations,
} from '../rations/rations-editor.ts';
import {
    forecastRations,
    getRationDay,
    getRationsContext,
} from '../rations/rations-state.ts';
import { canNavigate, changeVoyage } from '../voyage/voyage-editor.ts';
import {
    seaCondition,
    seaDueAt,
    voyageEstimate,
} from '../voyage/voyage-state.ts';
import {
    clearShipLog,
    commitShipChange,
    getRevertReceiptId,
    readReceipt,
    readReceipts,
    readUndoHistory,
    getUndoCorrections,
    canUndoShipChange,
} from './ship-commit.ts';
import { revertLogEntry, reviewShipUndo } from './ship-undo.ts';
import { renderShipChild, waitForShipDialog } from './ship-dialog.ts';
import {
    addShipNote,
    editCrewRating,
    editShipDetails,
    editShipTreasury,
    editShipRow,
    editShipSailors,
    isShipSection,
    removeShipRow,
} from './ship-editor.ts';
import { attachShipHpInput } from './ship-hp-input.ts';
import { getShipState, SHIP_SUBTYPE } from './ship-model.ts';
import {
    CARGO_CATEGORIES,
    baseCrewQuality,
    crewQualityRatings,
    crewTotals,
    formatDate,
    formatKg,
    loadBreakdown,
    loadTotals,
    logPage,
    resolveShipHp,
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
    { key: 'rations', label: 'Rations' },
    { key: 'combat', label: 'Combat' },
    { key: 'maintenance', label: 'Maintenance' },
    { key: 'voyage', label: 'Voyage' },
    { key: 'log', label: 'Log' },
] as const;
const shipRenderSummary = Symbol('ship render summary');
const shipRenderState = Symbol('ship render state');
const compactViewport =
    '(max-width: 640px), (max-height: 480px), (pointer: coarse)';
const scopes = [
    { value: 'ship', label: 'Ship' },
    { value: 'crew', label: 'Crew' },
    { value: 'cargo', label: 'Cargo & Passengers' },
    { value: 'rations', label: 'Rations' },
    { value: 'combat', label: 'Combat' },
    { value: 'maintenance', label: 'Maintenance' },
    { value: 'voyage', label: 'Voyage' },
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
        capacity: ship.capacityKg ? formatKg(ship.capacityKg) : 'â€”',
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

function getMobilePosition(view: Window) {
    const viewport = view.visualViewport;
    const width = viewport?.width ?? view.innerWidth;
    const height = viewport?.height ?? view.innerHeight;
    return {
        width: width * 0.9,
        height: height * 0.9,
        left: (viewport?.offsetLeft ?? 0) + width * 0.05,
        top: (viewport?.offsetTop ?? 0) + height * 0.05,
    };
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
                shipImage: ShipManifestSheet.#chooseImage,
                shipFilter: ShipManifestSheet.#filter,
                shipClear: ShipManifestSheet.#clear,
                shipPage: ShipManifestSheet.#page,
                shipRations: ShipManifestSheet.#rations,
                shipForecast: ShipManifestSheet.#forecast,
                shipVoyage: ShipManifestSheet.#voyage,
                shipCombat: ShipManifestSheet.#combat,
                shipMaintenance: ShipManifestSheet.#maintenance,
                shipRevert: ShipManifestSheet.#revert,
                shipClearLogs: ShipManifestSheet.#clearLogs,
            },
        };

        static override PARTS = {
            summary: { template: `${path}/summary.hbs` },
            navigation: { template: `${path}/navigation.hbs` },
            body: { template: `${path}/body.hbs`, scrollable: [''] },
        };

        #view: ShipView = 'overview';
        #isEditing = false;
        #weaponDropPanel?: HTMLElement;
        #isDark: boolean | undefined;
        #isBusy = false;
        #pendingHp: Promise<void> | undefined;
        #cargoFilter = { text: '', category: '' };
        #logFilter = { text: '', scope: '', user: '', since: '', until: '' };
        #logPageIndex = 0;
        #forecastDays = 5;
        #rationViewDay: number | undefined;
        #worldTimeHook: number | undefined;
        #stopMobileRotation: (() => void) | undefined;

        override get title(): string {
            return '';
        }

        protected override async _preFirstRender(
            context: Record<string, unknown>,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._preFirstRender(context, options);
            if (!window.matchMedia(compactViewport).matches) return;
            options.position = {
                ...options.position,
                ...getMobilePosition(window),
            };
        }

        protected override async _onFirstRender(
            context: object,
            options: HandlebarsRenderOptions,
        ): Promise<void> {
            await super._onFirstRender(context, options);
            const view = this.element.ownerDocument.defaultView;
            const compact = view?.matchMedia(compactViewport);
            if (!view || !compact?.matches) return;

            const orientation = view.matchMedia('(orientation: landscape)');
            let frame: number | undefined;
            const onRotation = () => {
                if (frame !== undefined) view.cancelAnimationFrame(frame);
                // Run after Foundry's resize handler clamps the old window size.
                frame = view.requestAnimationFrame(() => {
                    frame = undefined;
                    if (compact.matches && this.rendered && !this.minimized)
                        this.setPosition(getMobilePosition(view));
                });
            };
            orientation.addEventListener('change', onRotation);
            this.#stopMobileRotation = () => {
                orientation.removeEventListener('change', onRotation);
                if (frame !== undefined) view.cancelAnimationFrame(frame);
            };
        }

        protected override async _preparePartContext(
            id: string,
            context: ApplicationRenderContext,
            options: HandlebarsRenderOptions,
        ) {
            const base = await super._preparePartContext(id, context, options);
            // Embedded weapon definitions are resolved once per render, shared
            // by the summary, navigation and body template parts.
            const shared = context as ApplicationRenderContext & {
                [shipRenderSummary]?: ReturnType<typeof getRenderSummary>;
                [shipRenderState]?: ShipState;
            };
            const ship = (shared[shipRenderState] ??= getShipState(this.actor));
            const canEditShip = this.#canEditShip;
            const common = {
                ...base,
                canEditShip,
                isEditing: canEditShip && this.#isEditing,
            };
            // Foundry shares this context across the parts of a single render.
            if (id === 'summary')
                return {
                    ...common,
                    ...(shared[shipRenderSummary] ??= getRenderSummary(ship)),
                    name: this.actor.name,
                    image: this.actor.img,
                    isUnlinkedToken: this.actor.isToken,
                    kind: ship.kind,
                    captain: ship.captain,
                    quality: ship.maintenance?.qualityEffects.length
                        ? effectiveQuality(ship, getRationDay())
                        : baseCrewQuality(ship),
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
                    treasury: ship.treasury,
                    lengthFt: ship.lengthFt,
                    beamFt: ship.beamFt,
                    heightFt: ship.heightFt,
                    components: ship.components
                        .filter((row) => row.armamentType !== 'weapon')
                        .map((row) => ({
                            ...row,
                            canConfigure: row.armamentType !== 'group',
                            canRemove:
                                row.armamentType !== 'group' &&
                                !['hull', 'sails', 'helm'].includes(row.id),
                            canEditHp:
                                canEditShip &&
                                (row.armamentType !== 'group' ||
                                    (this.#isEditing && game.user.isGM)),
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
                    baseQuality: baseCrewQuality(ship),
                    crewRatings: crewQualityRatings(ship),
                    canAddPerson: canEditShip && game.user.isGM,
                    sailors: ship.sailors,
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
                const load =
                    shared[shipRenderSummary]?.load ?? getLoadContext(ship);
                return {
                    ...common,
                    load,
                    breakdown: loadBreakdown(load, ship.capacityKg),
                    hasLoadBar: ship.capacityKg > 0,
                    hasSinkingFlood: ship.floodingLevel > 4,
                    isCargo: true,
                    canStoreWeapons: this.#canReceiveWeapon,
                    cargoFilter: this.#cargoFilter,
                    categories: CARGO_CATEGORIES.map((value) => ({
                        value,
                        isSelected: value === category,
                    })),
                    cargo: cargo.map((row) => ({
                        ...row,
                        totalKg: formatKg(row.quantity * row.kgPerUnit),
                        isFoodCargo: row.category === 'Food',
                    })),
                    passengers: ship.passengers,
                    storedWeapons: getStoredWeapons(ship),
                };
            }
            if (this.#view === 'rations') {
                const day = getRationDay();
                this.#rationViewDay = day;
                const load =
                    shared[shipRenderSummary]?.load ?? getLoadContext(ship);
                const rations = getRationsContext(
                    ship.rations,
                    day,
                    ship.rationSettledDay,
                    load.aboard,
                    this.#forecastDays,
                );
                return {
                    ...common,
                    isRations: true,
                    canSettleRations: canEditShip && game.user.isGM,
                    load,
                    foodKg: formatKg(load.rations),
                    hasLegacyFood: ship.cargo.some(
                        (row) => row.category === 'Food',
                    ),
                    rations: {
                        ...rations,
                        entries: rations.entries.map((batch) => ({
                            ...batch,
                            weight: formatKg(batch.kg),
                            unitWeight: formatKg(batch.kgPerPortion),
                        })),
                    },
                };
            }
            if (this.#view === 'voyage') {
                const voyage = ship.voyage;
                const isGm = canEditShip && game.user.isGM;
                if (!voyage) return { ...common, isVoyage: true, isGm };
                const now = game.time.worldTime;
                const secondsPerDay = game.time.calendar.componentsToTime({
                    day: 1,
                });
                const estimate = voyageEstimate(voyage.plan);
                const due = seaDueAt(voyage, secondsPerDay);
                const isDraft = voyage.phase === 'draft';
                const isActive = voyage.phase === 'active';
                const isPaused = voyage.phase === 'paused';
                const isClosed = voyage.phase === 'closed';
                const isDue = !isClosed && due !== null && now >= due;
                const elapsed =
                    voyage.startedAt === null
                        ? 0
                        : Math.max(
                              0,
                              ((voyage.endedAt ?? now) - voyage.startedAt) /
                                  secondsPerDay,
                          );
                const remaining = isClosed
                    ? 0
                    : Math.max(0, estimate.days + voyage.delay - elapsed);
                const condition = voyage.sea
                    ? seaCondition(voyage.sea.die)
                    : undefined;
                const load =
                    shared[shipRenderSummary]?.load ?? getLoadContext(ship);
                const rationDays = Math.ceil(remaining);
                const forecast = isClosed
                    ? undefined
                    : forecastRations(
                          ship.rations,
                          getRationDay(now),
                          ship.rationSettledDay,
                          load.aboard,
                          rationDays,
                      );
                const needsReview =
                    !isClosed && voyage.checks.at(-1)?.consequence === null;
                const canCheck =
                    isActive &&
                    !!condition &&
                    !isDue &&
                    !needsReview &&
                    voyage.checks.length < estimate.checks;
                return {
                    ...common,
                    isVoyage: true,
                    isGm,
                    voyage,
                    estimate,
                    isDraft,
                    isActive,
                    isPaused,
                    isClosed,
                    isDue,
                    elapsed: formatKg(elapsed),
                    remaining: formatKg(remaining),
                    normalDays: formatKg(estimate.normal),
                    estimatedDays: formatKg(
                        voyage.originalDays ?? estimate.days,
                    ),
                    revisedDays: formatKg(estimate.days + voyage.delay),
                    nextSea:
                        due === null || isClosed
                            ? ''
                            : formatKg(
                                  Math.max(0, (due - now) / secondsPerDay),
                              ),
                    condition,
                    dc:
                        estimate.baseDc +
                        voyage.plan.dcAdjustment +
                        (condition?.modifier ?? 0),
                    forecast,
                    load,
                    needsReview,
                    canRequest: isGm && canCheck && !voyage.isCheckRequested,
                    canRollNavigation:
                        canEditShip &&
                        canCheck &&
                        voyage.isCheckRequested &&
                        canNavigate(voyage),
                    navigator: voyage.plan.navigatorId
                        ? (game.actors.get(voyage.plan.navigatorId)?.name ??
                          'Linked navigator')
                        : 'GM',
                };
            }
            if (this.#view === 'combat') {
                const combat = getCombat(ship);
                const limit = shipActionLimit(crewTotals(ship).active);
                const actionsLeft = Math.max(0, limit - combat.used.length);
                const movement = combatMovement(ship);
                const isMoving = combat.isOpen && combat.used.includes('move');
                const shotsByWeapon = new Map(
                    combat.shots?.map((shot) => [shot.componentId, shot]),
                );
                const weaponsById = new Map(
                    combat.weapons.map((weapon) => [
                        weapon.componentId,
                        weapon,
                    ]),
                );
                const stationsById = new Map(
                    ship.stations.map((station) => [station.id, station.name]),
                );
                const itemsById = new Map(
                    ship.weaponItems?.map((item) => [item.id, item]),
                );
                return {
                    ...common,
                    isCombat: true,
                    isGm: canEditShip && game.user.isGM,
                    canManageArmament: common.isEditing && game.user.isGM,
                    storedWeapons: getStoredWeapons(ship),
                    combat,
                    limit,
                    actionsLeft,
                    movement,
                    isMoving,
                    canMove:
                        combat.isOpen &&
                        !!actionsLeft &&
                        !isMoving &&
                        movement.speed > 0 &&
                        isStationReady(ship, 'sails'),
                    canReassign:
                        combat.isOpen &&
                        !!actionsLeft &&
                        !combat.used.includes('reassign'),
                    remainingFt: Math.max(
                        0,
                        Math.min(movement.speed, combat.moveSpeed) -
                            combat.moved,
                    ),
                    usedActions: combat.used
                        .map(
                            (action) =>
                                ({
                                    move: 'Move',
                                    cannons: 'Fire Cannons',
                                    ballistas: 'Fire Ballistas',
                                    'damage-control': 'Damage Control',
                                    reassign: 'Reassign Crew',
                                })[action],
                        )
                        .join(' Â· '),
                    armament: getArmamentGroups(ship.components).map(
                        ({ group, weapons }) => ({
                            ...group,
                            station: stationsById.get(group.stationId ?? ''),
                            isEmpty: weapons.length === 0,
                            weapons: weapons.map((component) => {
                                const weapon = weaponsById.get(component.id);
                                const shot = shotsByWeapon.get(component.id);
                                const hasFired = combat.isOpen && !!shot;
                                return {
                                    ...component,
                                    itemImage: component.itemId
                                        ? itemsById.get(component.itemId)?.img
                                        : undefined,
                                    weapon,
                                    hasFired,
                                    canFire:
                                        !!weapon &&
                                        combat.isOpen &&
                                        !hasFired &&
                                        group.hp > 0,
                                    sailorNeed: weapon?.crew ?? 2,
                                    attackFormula:
                                        weapon &&
                                        `(${weapon.attackFormula ?? '1d20'}) + (${weapon.attack})`,
                                    damageFormula:
                                        weapon &&
                                        (weapon.damageFormula ||
                                            weaponDamage(
                                                {
                                                    ...weapon,
                                                    payload: 'Standard',
                                                },
                                                '',
                                            )),
                                    damageType:
                                        weapon?.damageType ??
                                        (weapon?.kind === 'Cannon'
                                            ? 'Bludgeoning'
                                            : 'Piercing'),
                                    hasRolls:
                                        shot?.attackTotal != null ||
                                        shot?.damageTotal != null,
                                    hasAttack: shot?.attackTotal != null,
                                    hasDamage: shot?.damageTotal != null,
                                    attackTotal: shot?.attackTotal,
                                    damageTotal: shot?.damageTotal,
                                };
                            }),
                        }),
                    ),
                    shots: combat.shots?.map((shot) => ({
                        ...shot,
                        canRollAttack:
                            !!shot.attackFormula && shot.attackTotal === null,
                        canRollDamage: shot.damageTotal === null,
                        hasAttack: shot.attackTotal !== null,
                        hasDamage: shot.damageTotal !== null,
                        damageOptions: shot.damageOptions.map(
                            (option, index) => ({
                                ...option,
                                action: `damage-${index}`,
                            }),
                        ),
                    })),
                };
            }
            if (this.#view === 'maintenance') {
                const maintenance = getMaintenance(ship);
                const combat = getCombat(ship);
                const day = getRationDay();
                return {
                    ...common,
                    isMaintenance: true,
                    isGm: canEditShip && game.user.isGM,
                    maintenance,
                    flooding: ship.floodingLevel,
                    isSinking: ship.floodingLevel > 4,
                    requiredFireCrew: fireCrew[maintenance.fire],
                    canRespond:
                        canEditShip &&
                        combat.isOpen &&
                        !combat.used.includes('damage-control') &&
                        combat.used.length <
                            shipActionLimit(crewTotals(ship).active),
                    canSettleRound:
                        !game.combat ||
                        maintenance.floodEncounterId !== game.combat.id ||
                        (game.combat.round ?? 0) > maintenance.floodRound,
                    quality: effectiveQuality(ship, day),
                    baseQuality: baseCrewQuality(ship),
                    qualityEffects: maintenance.qualityEffects.filter(
                        (effect) =>
                            effect.expiresDay === null ||
                            day < effect.expiresDay,
                    ),
                    crises: maintenance.crises.map((crisis) => ({
                        ...crisis,
                        severityName: crisisSeverity[crisis.severity - 1],
                        isResolved: crisis.progress >= crisis.required,
                    })),
                };
            }
            const filter = this.#logFilter;
            const canManageLogs = common.isEditing && game.user.isGM;
            const receipts = readReceipts(this.actor);
            const history =
                canEditShip && game.user.isGM
                    ? readUndoHistory(this.actor)
                    : [];
            const reversible = new Set(
                history
                    .filter(
                        (entry) =>
                            !readReceipt(
                                this.actor,
                                getRevertReceiptId(entry.id),
                            ) &&
                            (getUndoCorrections(entry).length > 0 ||
                                (entry.undo &&
                                    canUndoShipChange(this.actor, entry.undo))),
                    )
                    .map(({ id }) => id),
            );
            const log = logPage(
                receipts,
                {
                    ...filter,
                    since: dateBoundary(filter.since),
                    until: dateBoundary(filter.until, true),
                },
                this.#logPageIndex,
            );
            return {
                ...common,
                isLog: true,
                canManageLogs,
                logFilter: filter,
                log: {
                    ...log,
                    rows: log.rows.map((row) => ({
                        ...row,
                        canRevert: canManageLogs && reversible.has(row.id),
                    })),
                },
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
            if (this.#canReceiveWeapon) {
                const panel = this.element.querySelector<HTMLElement>(
                    this.#view === 'cargo' ? '.ship-body' : '.ship-armament',
                );
                if (panel && panel !== this.#weaponDropPanel) {
                    this.#weaponDropPanel = panel;
                    attachArmamentDrag(
                        panel,
                        this.#view === 'cargo'
                            ? undefined
                            : (weaponId, groupId) => {
                                  if (!this.#isEditing || !game.user.isGM)
                                      return;
                                  void this.#save(async () =>
                                      changeWeaponGroup(
                                          getShipState(this.actor),
                                          weaponId,
                                          groupId,
                                      ),
                                  );
                              },
                        (uuid, groupId) => {
                            void this.#importWeapon(groupId, uuid);
                        },
                    );
                }
            }
            if (this.#view === 'rations' || this.#view === 'voyage') {
                this.#worldTimeHook ??= Hooks.on(
                    'updateWorldTime',
                    (worldTime) => {
                        if (
                            this.rendered &&
                            (this.#view === 'voyage' ||
                                (this.#view === 'rations' &&
                                    getRationDay(worldTime) !==
                                        this.#rationViewDay))
                        )
                            void this.#renderParts(['body']);
                    },
                );
            } else this.#stopRationUpdates();
        }

        protected override _onClose(options: ApplicationClosingOptions): void {
            this.#weaponDropPanel = undefined;
            this.#stopMobileRotation?.();
            this.#stopMobileRotation = undefined;
            this.#stopRationUpdates();
            super._onClose(options);
        }

        #stopRationUpdates(): void {
            if (this.#worldTimeHook === undefined) return;
            Hooks.off('updateWorldTime', this.#worldTimeHook);
            this.#worldTimeHook = undefined;
        }

        protected override _attachPartListeners(
            id: string,
            element: HTMLElement,
            options: HandlebarsRenderOptions,
        ): void {
            super._attachPartListeners(id, element, options);
            if (id !== 'body' || !this.#canEditShip) return;
            if (this.#view !== 'overview') return;
            const panel = element.querySelector<HTMLElement>('.ship-condition');
            if (panel)
                attachShipHpInput(panel, (input, component, value) =>
                    this.#queueHp(input, component, value),
                );
        }

        get #canReceiveWeapon(): boolean {
            return (
                this.#canEditShip &&
                game.user.isGM &&
                (this.#view === 'combat' || this.#view === 'cargo')
            );
        }

        #importWeapon(groupId?: string, uuid?: string) {
            if (!this.#canReceiveWeapon || (!uuid && !this.#isEditing)) return;
            return this.#withShipUpdate(async () => {
                const isCargo = this.#view === 'cargo';
                const source = uuid
                    ? await foundry.utils.fromUuid(uuid)
                    : await chooseWeapon(this);
                if (
                    !this.#canReceiveWeapon ||
                    !(source instanceof foundry.documents.Item) ||
                    source.type !== SHIP_WEAPON_TYPE ||
                    ((isCargo || !this.#isEditing) && !source.pack)
                )
                    return;
                if (isCargo) {
                    if (this.#view === 'cargo')
                        await receiveWeapon(this.actor, this, source);
                    return;
                }
                const revisions = { ...getShipState(this.actor).revisions };
                const received = await receiveWeapon(this.actor, this, source);
                // Creating an embedded Item can rerender the sheet before the
                // promise resolves. A connected sheet can still be rendering.
                if (
                    !received ||
                    !this.element?.isConnected ||
                    !this.#canReceiveWeapon ||
                    this.#view !== 'combat'
                )
                    return;
                const change = mountWeapon(
                    getShipState(this.actor),
                    getOwnedWeapon(received),
                    groupId,
                );
                if (change)
                    await commitShipChange(
                        this.actor,
                        revisions,
                        change,
                        foundry.utils.randomID(),
                    );
            });
        }

        get #darkTheme(): boolean {
            return (
                this.#isDark ??
                foundry.applications.apps.DocumentSheetConfig.getSheetThemeForDocument(
                    this.actor,
                ) !== 'light'
            );
        }

        get isArmamentEditing(): boolean {
            return (
                this.#canEditShip &&
                this.#isEditing &&
                game.user.isGM &&
                this.#view === 'combat'
            );
        }

        // boolean-name-exempt: Foundry ActorSheetV2 drag-and-drop override.
        protected override _canDragDrop(): boolean {
            // The Armament panel owns drops and filters them before any document is created.
            return false;
        }

        // boolean-name-exempt: Foundry ActorSheetV2 drag-and-drop override.
        protected override _canDragStart(): boolean {
            return this.isArmamentEditing;
        }

        get #canEditShip(): boolean {
            return this.isEditable && this.actor.isOwner && !this.actor.isToken;
        }

        #renderParts(parts: string[]) {
            const options: Partial<HandlebarsRenderOptions> = { parts };
            return this.render(options);
        }

        async #withShipUpdate(action: () => Promise<void>) {
            if (!this.#canEditShip || this.#isBusy) return;
            this.#isBusy = true;
            try {
                if (this.#pendingHp) await this.#pendingHp;
                await action();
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

        #save(prepare: () => Promise<ShipChange | null>) {
            return this.#withShipUpdate(async () => {
                const revisions = { ...getShipState(this.actor).revisions };
                const change = await prepare();
                if (!change || !this.rendered || !this.#canEditShip) return;
                const originalId = change.revertOf ?? change.undoOf;
                await commitShipChange(
                    this.actor,
                    revisions,
                    change,
                    originalId
                        ? getRevertReceiptId(originalId)
                        : foundry.utils.randomID(),
                );
                await change.afterCommit?.();
            });
        }

        #queueHp(input: HTMLInputElement, id: string, value: string) {
            const update = async () => {
                if (!this.#canEditShip) return;
                const ship = getShipState(this.actor);
                const row = ship.components.find(
                    (component) => component.id === id,
                );
                if (
                    !row ||
                    row.armamentType === 'weapon' ||
                    (row.armamentType === 'group' &&
                        (!this.#isEditing || !game.user.isGM))
                )
                    return;
                const hp = resolveShipHp(value, row.hp, row.maxHp);
                if (hp === row.hp) return;
                try {
                    await commitShipChange(
                        this.actor,
                        ship.revisions,
                        {
                            scope: 'ship',
                            watched: ['ship'],
                            summary: `Updated ${row.name} HP`,
                            detail: `${row.hp} â†’ ${hp} / ${row.maxHp} HP`,
                            update: {
                                'system.components': ship.components.map(
                                    (component) =>
                                        component.id === id
                                            ? { ...component, hp }
                                            : component,
                                ),
                            },
                        },
                        foundry.utils.randomID(),
                    );
                    if (input.ownerDocument.activeElement !== input)
                        input.value = String(hp);
                } catch (error) {
                    ui.notifications?.warn(
                        error instanceof Error
                            ? error.message
                            : 'HP could not be saved.',
                    );
                }
            };
            const pending = this.#pendingHp?.then(update) ?? update();
            this.#pendingHp = pending;
            void pending.finally(() => {
                if (this.#pendingHp === pending) this.#pendingHp = undefined;
            });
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
            if (kind === 'details' && this.#isEditing)
                return this.#save(() => editShipDetails(this.actor, this));
            if (kind === 'treasury' && this.#isEditing)
                return this.#save(() => editShipTreasury(this.actor, this));
            if (kind === 'note') return this.#save(() => addShipNote(this));
            if (kind === 'sailors')
                return this.#save(() => editShipSailors(this.actor, this));
            if (kind === 'loyalty' || kind === 'skill')
                return this.#save(() => editCrewRating(this.actor, this, kind));
            if (!isShipSection(section)) return;
            if (section === 'officers' && !row && !game.user.isGM) return;
            if (
                !this.#isEditing &&
                (section === 'components' || (section === 'stations' && !row))
            )
                return;
            return this.#save(() =>
                editShipRow(this.actor, this, section, row, this.#isEditing),
            );
        }

        static #rations(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const { kind, row } = target.dataset;
            if (kind === 'add' || (kind === 'convert' && row))
                return this.#save(() => addShipFood(this.actor, this, row));
            if (kind === 'adjust' && row)
                return this.#save(() => adjustShipFood(this.actor, this, row));
            if (kind === 'settle' && game.user.isGM)
                return this.#save(() => settleShipRations(this.actor, this));
        }

        static #voyage(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const action = target.dataset.kind;
            if (action)
                return this.#save(() => changeVoyage(this.actor, this, action));
        }

        static #combat(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const { kind, row } = target.dataset;
            if (kind === 'catalog' && row) return this.#importWeapon(row);
            if (kind === 'remove-stored' && row) {
                if (!this.isArmamentEditing) return;
                return this.#withShipUpdate(async () => {
                    const item = this.actor.items.get(row);
                    if (item?.type !== SHIP_WEAPON_TYPE) return;
                    const isConfirmed =
                        await foundry.applications.api.DialogV2.confirm({
                            window: { title: 'Remove stored ship weapon' },
                            content:
                                '<p>Permanently remove this stored weapon from the ship?</p>',
                            rejectClose: false,
                        });
                    if (
                        !isConfirmed ||
                        !this.isArmamentEditing ||
                        this.actor.items.get(row) !== item ||
                        getShipState(this.actor).components.some(
                            (component) => component.itemId === row,
                        )
                    )
                        return;
                    await this.actor.deleteEmbeddedDocuments('Item', [row]);
                });
            }
            if (kind === 'open-item' && row) {
                if (!this.isArmamentEditing) return;
                const item = this.actor.items.get(row);
                const sheet =
                    item instanceof foundry.documents.Item &&
                    item.type === SHIP_WEAPON_TYPE
                        ? item.sheet
                        : undefined;
                if (sheet instanceof ApplicationV2)
                    void sheet.render({ force: true });
                return;
            }
            if (kind === 'mount-item' && row) {
                if (!this.isArmamentEditing) return;
                return this.#save(async () => {
                    const item = this.actor.items.get(row);
                    return item?.type === SHIP_WEAPON_TYPE
                        ? mountWeapon(
                              getShipState(this.actor),
                              getOwnedWeapon(item),
                          )
                        : null;
                });
            }
            if (kind === 'unmount-item' && row) {
                if (!this.isArmamentEditing) return;
                return this.#save(async () =>
                    unmountWeapon(getShipState(this.actor), row),
                );
            }
            if (kind)
                return this.#save(() =>
                    changeShipCombat(
                        this.actor,
                        this,
                        kind,
                        row,
                        this.#isEditing,
                    ),
                );
        }

        static #maintenance(
            this: ShipManifestSheet,
            _event: Event,
            target: HTMLElement,
        ) {
            const { kind, row } = target.dataset;
            if (kind)
                return this.#save(() =>
                    changeMaintenance(this.actor, this, kind, row),
                );
        }

        static #revert(
            this: ShipManifestSheet,
            _event: PointerEvent,
            target: HTMLElement,
        ) {
            const id = target.dataset.row;
            if (!id || !this.#isEditing || !game.user.isGM) return;
            return this.#save(async () => {
                const entry = readUndoHistory(this.actor).find(
                    (row) => row.id === id,
                );
                return entry && getUndoCorrections(entry).length
                    ? revertLogEntry(this.actor, id)
                    : reviewShipUndo(this.actor, this, id);
            });
        }

        static #clearLogs(this: ShipManifestSheet) {
            if (!this.#isEditing || !game.user.isGM) return;
            return this.#withShipUpdate(async () => {
                const isConfirmed =
                    await foundry.applications.api.DialogV2.confirm({
                        window: { title: 'Clear Logs' },
                        content:
                            '<p>Delete all log entries for this ship? This cannot be undone.</p>',
                        yes: { label: 'Clear Logs', default: false },
                        no: { label: 'Cancel', default: true },
                        modal: true,
                        rejectClose: false,
                    });
                if (
                    !isConfirmed ||
                    !this.rendered ||
                    !this.#isEditing ||
                    !this.#canEditShip
                )
                    return;
                this.#logPageIndex = 0;
                await clearShipLog(this.actor);
            });
        }

        static #forecast(this: ShipManifestSheet) {
            const input = this.element.querySelector<HTMLInputElement>(
                '[name="forecast-days"]',
            );
            if (!input?.reportValidity()) return;
            const days = input.valueAsNumber;
            if (Number.isInteger(days) && days >= 1 && days <= 3650) {
                this.#forecastDays = days;
                return this.#renderParts(['body']);
            }
        }

        static async #chooseImage(this: ShipManifestSheet) {
            if (!this.#canEditShip) return;
            const choice = await waitForShipDialog(this, {
                window: { title: 'Ship artwork' },
                modal: true,
                content: '<p>Choose which image to change.</p>',
                buttons: [
                    { action: 'portrait', label: 'Portrait', default: true },
                    { action: 'token', label: 'Token image' },
                ],
            });
            if (!this.rendered || (choice !== 'portrait' && choice !== 'token'))
                return;
            const isTokenImage = choice === 'token';
            const key = isTokenImage ? 'prototypeToken.texture.src' : 'img';
            const actor = this.actor;
            const pickerOptions: Partial<FilePickerConfiguration> = {
                current:
                    (isTokenImage
                        ? actor.prototypeToken.texture.src
                        : actor.img) ?? '',
                type: isTokenImage ? 'imagevideo' : 'image',
                callback: (image: string) =>
                    this.#save(async () => ({
                        scope: 'ship',
                        watched: ['ship'],
                        summary: isTokenImage
                            ? 'Updated token image'
                            : 'Updated portrait',
                        detail: image,
                        update: { [key]: image },
                    })),
            };
            await renderShipChild(
                this,
                new foundry.applications.apps.FilePicker.implementation(
                    pickerOptions as FilePickerConfiguration,
                ),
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
                removeShipRow(this.actor, this, section, row),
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
