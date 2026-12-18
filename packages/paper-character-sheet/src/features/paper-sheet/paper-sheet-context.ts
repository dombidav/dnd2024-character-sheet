import { ResourceUtils } from '@template/dnd5e-core';
import { type ApplicationRenderContext } from '@client/applications/_types.mjs';
import { getInventoryChest } from './paper-sheet-chest.ts';
import {
    carriedGear,
    chestStorage,
    getInventoryLocation,
    getOriginalContainerName,
    getStorageLocations,
    getStorageLocationId,
    isInventoryItem,
    isReadied,
} from './paper-sheet-inventory.ts';
import { getWorkflowAvailability } from './paper-sheet-native.ts';
import {
    getUtilizeDefinition,
    prepareUtilizeRow,
} from './paper-sheet-utilize.ts';
import { type PaperUtilizeRow } from './paper-sheet-utilize.types.js';
import {
    VIEWS,
    canToggleSpellPreparation,
    canUseItem,
    getActivityLabels,
    getCharacterIdentity,
    getItemPreview,
    getPreparedChecks,
    getPreparationPools,
    getSpellPreparation,
    isCombatItem,
    isPaperItem,
    signed,
} from './paper-sheet-data.ts';
import {
    type PaperActor,
    type PaperItemRow,
    type PaperRenderState,
} from './paper-sheet.types.js';

const identityTypes = new Set(['class', 'subclass', 'race', 'background']);
const viewLinks = Object.entries(VIEWS);

export async function preparePaperContext(
    partId: string,
    base: ApplicationRenderContext,
    actor: PaperActor,
    state: PaperRenderState,
) {
    const { canReadStats, canEdit } = state;
    if (partId === 'summary') {
        const identity = {
            ...base,
            name: actor.name,
            img: actor.img,
            canReadStats,
            canEdit,
            canEditName: canEdit && state.isEditing,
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
            isEditing: canEdit && state.isEditing,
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
            isEditing: state.isEditing,
            isDark: state.isDark,
            views: viewLinks.map(([id, label]) => ({
                id,
                label,
                isActive: id === state.view,
            })),
        };
    }
    if (!canReadStats) return { ...base, canReadStats };

    const view = state.view;
    const rows: PaperItemRow[] = [];
    const actions: PaperItemRow[] = [];
    const utilizeRows: PaperUtilizeRow[] = [];
    let utilizeCount = 0;
    const classFeatures: PaperItemRow[] = [];
    const speciesTraits: PaperItemRow[] = [];
    const feats: PaperItemRow[] = [];
    const isGM = game.user.isGM;
    const chest = view === 'inventory' ? getInventoryChest(actor) : undefined;
    const locations =
        view === 'inventory' ? await getStorageLocations(actor, chest) : [];
    const locationById = new Map(
        locations.map((location) => [location.id, location]),
    );
    for (const item of actor.items) {
        if (!isPaperItem(item)) continue;
        if (view === 'character' && isInventoryItem(item)) {
            const definition = getUtilizeDefinition(item, isGM);
            if (definition) {
                utilizeCount++;
                if (state.isUtilizeView)
                    utilizeRows.push(
                        prepareUtilizeRow(item, definition, canEdit),
                    );
            }
        }
        const isInView =
            view === 'character'
                ? item.type === 'feat' ||
                  (!state.isUtilizeView && isCombatItem(item.type, item))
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
                    : typeof quantity === 'number' && view === 'inventory'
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
                preparation === 'Prepared' || preparation === 'Always prepared',
            canEquip,
            canMove: canEquip && canEdit && item.isOwner,
            locationId: location?.id,
            locationName: location?.name,
            originalName:
                canEquip && item.type === 'container'
                    ? getOriginalContainerName(item)
                    : undefined,
            isContainer: view === 'inventory' && item.type === 'container',
            canDrag: canEdit && item.isOwner,
            isFavorite:
                canEdit &&
                item.isOwner &&
                actor.system.hasFavorite(
                    foundry.utils.buildRelativeUuid(item, actor),
                ),
            isEquipped:
                canEquip && location?.id === carriedGear.id && isReadied(item),
            preview: getItemPreview(item, isGM, state.previews),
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
                preview: getItemPreview(item, isGM, state.previews),
            });
        }
    }
    if (view === 'spells') rows.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    const common = {
        ...base,
        view,
        canReadStats,
        canEdit,
        isEditing: canEdit && state.isEditing,
        rows,
        search: state.search,
        isCharacter: view === 'character',
        isSpells: view === 'spells',
        isInventory: view === 'inventory',
        title: VIEWS[view],
    };
    const { attributes, details } = actor.system;
    if (view === 'character') {
        utilizeRows.sort((a, b) => a.label.localeCompare(b.label));
        return {
            ...common,
            actions,
            isUtilizeView: state.isUtilizeView,
            utilizeCount,
            utilizeRows,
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
            hasConcentration: (actor.concentration?.effects.size ?? 0) > 0,
            hitDice: attributes.hd,
            death: attributes.death,
            effects: actor.appliedEffects.map((effect) => effect.name),
        };
    }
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
            locationById.get(state.storageId) ?? carriedGear;
        return {
            ...common,
            showContainers: state.isContainerView,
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
    const levelingMode: unknown = game.settings.get('dnd5e', 'levelingMode');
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
