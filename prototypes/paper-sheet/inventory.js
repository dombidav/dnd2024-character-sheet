globalThis.initializePaperInventory = function initializePaperInventory(
    entries,
    notify,
    updateEquipment,
) {
    const doc = globalThis.document;
    const byId = (id) => doc.getElementById(id);
    const view = byId('inventory');
    const stores = byId('inventory-stores');
    const panes = byId('inventory-panes');
    const allItems = byId('inventory-all');
    const tabs = [...view.querySelectorAll('[data-inventory-view]')];
    const weightSummary = byId('inventory-weight');
    const search = byId('item-search');
    const filter = byId('item-filter');
    const dialog = byId('inventory-dialog');
    const dialogContent = byId('inventory-dialog-content');
    const dismiss = byId('inventory-dialog-dismiss');
    const reducedMotion = globalThis.matchMedia(
        '(prefers-reduced-motion: reduce)',
    );

    const carried = {
        id: 'carried',
        name: 'Carried gear',
        capacity: 15000,
        icon: 11,
    };
    const offCharacter = {
        id: 'off-character',
        name: 'Off-character',
        icon: 11,
    };
    const storageDetail = 'Excluded from carried weight';
    const types = {
        backpack: {
            kind: 'backpack',
            originalName: 'Backpack',
            tare: 500,
            capacity: 3000,
            icon: 9,
            readyGroup: 'backpack',
        },
        pouch: {
            kind: 'pouch',
            originalName: 'Pouch',
            tare: 100,
            capacity: 600,
            icon: 10,
            readyGroup: 'pouch',
        },
        'component-pouch': {
            kind: 'pouch',
            originalName: 'Component Pouch',
            tare: 200,
            capacity: 600,
            icon: 10,
            readyGroup: 'pouch',
        },
        holding: {
            kind: 'holding',
            originalName: 'Bag of Holding',
            tare: 500,
            capacity: 50000,
            icon: 9,
        },
    };
    const readyLimits = {
        'large-weapon': [1, 'two-handed or Versatile weapon'],
        'one-handed': [2, 'one-handed items, including a shield'],
        'quick-use': [6, 'quick-use items'],
        armor: [1, 'suit of armor'],
        clothes: [1, 'set of clothes'],
        belt: [1, 'belt'],
        helmet: [1, 'helmet'],
        boots: [1, 'pair of boots'],
        ring: [2, 'rings'],
        cloak: [1, 'cloak'],
        neck: [1, 'necklace or amulet'],
        gloves: [1, 'pair of gloves'],
        bracers: [1, 'pair of bracers'],
        backpack: [1, 'backpack'],
        pouch: [2, 'pouches, including Component Pouches'],
    };
    const daggerSlots = 2;
    const containers = new Map([
        [carried.id, carried],
        [offCharacter.id, offCharacter],
        [
            'trail-backpack',
            {
                ...types.backpack,
                id: 'trail-backpack',
                name: 'Trail Backpack',
                parentId: carried.id,
            },
        ],
        [
            'belt-pouch',
            {
                ...types.pouch,
                id: 'belt-pouch',
                name: 'Belt Pouch',
                parentId: carried.id,
            },
        ],
        [
            'bag-of-holding',
            {
                ...types.holding,
                id: 'bag-of-holding',
                name: 'Bag of Holding',
                parentId: 'trail-backpack',
            },
        ],
        [
            'component-pouch',
            {
                ...types['component-pouch'],
                id: 'component-pouch',
                name: 'Component Pouch',
                parentId: 'trail-backpack',
            },
        ],
    ]);
    // Store mock weights in hundredths of a pound so an exact capacity stays valid.
    const items = new Map(
        [
            ['longbow', 'weapon', 200, 1, 0, carried.id, 'large-weapon'],
            ['shortsword', 'weapon', 200, 1, 1, carried.id, 'one-handed'],
            ['shield', 'armor', 600, 1, null, carried.id, 'one-handed'],
            ['dagger', 'weapon', 100, 1, 15, carried.id, 'small-weapon'],
            [
                'handaxe',
                'weapon',
                200,
                1,
                null,
                'bag-of-holding',
                'small-weapon',
            ],
            [
                'greataxe',
                'weapon',
                700,
                1,
                null,
                'bag-of-holding',
                'large-weapon',
            ],
            [
                'longsword',
                'weapon',
                300,
                1,
                1,
                'bag-of-holding',
                'large-weapon',
            ],
            ['studded-leather', 'armor', 1300, 1, 2, carried.id, 'armor'],
            ['travelers-clothes', 'gear', 400, 1, null, carried.id, 'clothes'],
            ['leather-belt', 'gear', 100, 1, null, carried.id, 'belt'],
            ['iron-helmet', 'armor', 200, 1, null, 'bag-of-holding', 'helmet'],
            ['travel-boots', 'gear', 200, 1, null, carried.id, 'boots'],
            ['silver-ring', 'gear', 5, 1, null, carried.id, 'ring'],
            ['travel-cloak', 'gear', 200, 1, null, 'bag-of-holding', 'cloak'],
            ['amber-amulet', 'gear', 25, 1, null, carried.id, 'neck'],
            ['leather-gloves', 'gear', 50, 1, null, 'bag-of-holding', 'gloves'],
            [
                'leather-bracers',
                'gear',
                50,
                1,
                null,
                'bag-of-holding',
                'bracers',
            ],
            ['quiver', 'gear', 100, 1, 3, carried.id, 'unlimited'],
            ['arrows', 'gear', 5, 20, 3, carried.id, 'unlimited'],
            ['waterskin', 'gear', 500, 1, 12, 'trail-backpack'],
            ['bedroll', 'gear', 700, 1, 4, 'bag-of-holding'],
            ['rope', 'gear', 500, 1, 6, 'trail-backpack'],
            ['lantern', 'gear', 200, 1, 7, 'trail-backpack'],
            ['rations', 'consumable', 200, 3, 8, 'bag-of-holding'],
            ['healing-potion', 'consumable', 50, 4, 5, 'belt-pouch'],
            [
                'ready-potions',
                'consumable',
                50,
                3,
                5,
                carried.id,
                'quick-use',
                'healing-potion',
            ],
            ['arcane-crystal', 'gear', 100, 1, null, 'belt-pouch'],
            ['spell-scroll', 'consumable', 10, 1, 14, 'belt-pouch'],
            ['compass', 'gear', 50, 1, 13, 'belt-pouch'],
        ].map(
            ([
                id,
                category,
                unitWeight,
                quantity,
                icon,
                parentId,
                readyGroup,
                entryId = id,
            ]) => [
                id,
                {
                    id,
                    category,
                    unitWeight,
                    quantity,
                    icon,
                    parentId,
                    readyGroup,
                    entryId,
                    name: entries[entryId][0],
                },
            ],
        ),
    );

    let activeId = carried.id;
    let isAllItems = true;
    let comparedId = 'trail-backpack';
    let nextEntry = 0;
    let inventoryState;
    let onDialogChoice;
    let draggedId;
    let dropTarget;

    const pounds = (weight) =>
        (weight / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const findEntry = (id) => items.get(id) ?? containers.get(id);
    const ownWeight = (entry) =>
        'quantity' in entry ? entry.unitWeight * entry.quantity : entry.tare;
    const htmlEntities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    };
    const escapeHtml = (value) =>
        value.replace(/[&<>"']/g, (char) => htmlEntities[char]);

    function stock() {
        return [...containers.values()]
            .filter((store) => store.originalName)
            .concat([...items.values()]);
    }

    function displayName(entry) {
        const original = entry.originalName;
        const name = entry.name ?? original;
        return (
            escapeHtml(name) +
            (original && original !== name
                ? ` <small class="inventory-original">(${escapeHtml(original)})</small>`
                : '')
        );
    }

    function inspectInventory(changes = [], removedId) {
        const projected = new Map([...containers, ...items]);
        if (removedId) projected.delete(removedId);
        for (const entry of changes) projected.set(entry.id, entry);

        const projectedLoads = new Map();
        const readyCounts = new Map();
        const equippedIds = new Set();
        const carriedIds = new Set();
        const storedIds = new Set();
        let shields = 0;
        for (const entry of projected.values()) {
            if (!entry.parentId) continue;
            const parent = projected.get(entry.parentId);
            const quantity = entry.quantity ?? 1;
            if (entry.kind === 'holding' && parent.kind !== 'backpack') {
                return {
                    issue: 'A Bag of Holding must be stored inside a backpack.',
                };
            }
            if (parent.id === carried.id) {
                if (entry.entryId && quantity) equippedIds.add(entry.entryId);
                if (entry.readyGroup !== 'unlimited') {
                    const group = entry.readyGroup ?? 'quick-use';
                    readyCounts.set(
                        group,
                        (readyCounts.get(group) ?? 0) + quantity,
                    );
                }
            }
            const weight = ownWeight(entry);
            let shouldCountWeight = true;
            for (
                let store = parent;
                store;
                store = projected.get(store.parentId)
            ) {
                if (store.id === offCharacter.id) {
                    storedIds.add(entry.id);
                    break;
                }
                if (shouldCountWeight) {
                    projectedLoads.set(
                        store.id,
                        (projectedLoads.get(store.id) ?? 0) + weight,
                    );
                }
                if (store.kind !== 'holding') continue;
                if (entry.kind === 'holding') {
                    return {
                        issue: 'A Bag of Holding cannot be placed inside another Bag of Holding.',
                    };
                }
                // The bag stops the weight, but its location still applies to its contents.
                shouldCountWeight = false;
            }
            if (!storedIds.has(entry.id) && entry.entryId && quantity) {
                carriedIds.add(entry.entryId);
                if (entry.entryId === 'shield') {
                    shields += quantity;
                    if (shields > 1)
                        return { issue: 'You can carry at most 1 shield.' };
                }
            }
        }

        for (const [group, [max, label]] of Object.entries(readyLimits)) {
            if ((readyCounts.get(group) ?? 0) > max) {
                return { issue: `You can ready at most ${max} ${label}.` };
            }
        }
        // Count dedicated gear first. Daggers and handaxes can use the remaining
        // quick-use places before taking any of the remaining one-handed places.
        const unassignedDaggers = Math.max(
            0,
            (readyCounts.get('small-weapon') ?? 0) - daggerSlots,
        );
        const quickUseFree =
            readyLimits['quick-use'][0] - (readyCounts.get('quick-use') ?? 0);
        const oneHandedFree =
            readyLimits['one-handed'][0] - (readyCounts.get('one-handed') ?? 0);
        if (Math.max(0, unassignedDaggers - quickUseFree) > oneHandedFree) {
            return {
                issue: 'Daggers and handaxes use the 2 dagger slots first, then quick-use slots, then one-handed slots. All compatible slots are full.',
            };
        }

        for (const store of projected.values()) {
            if (store.capacity === undefined) continue;
            const weight = projectedLoads.get(store.id) ?? 0;
            if (weight > store.capacity) {
                return {
                    issue: `${store.name} can hold at most ${pounds(store.capacity)} lb.`,
                };
            }
            projectedLoads.set(store.id, weight);
        }
        return { loads: projectedLoads, equippedIds, carriedIds, storedIds };
    }

    function applyInventoryChanges(
        changes,
        removedId,
        result = inspectInventory(changes, removedId),
    ) {
        if (result.issue) {
            showRestriction(result.issue);
            return false;
        }
        if (removedId) {
            containers.delete(removedId);
            items.delete(removedId);
        }
        for (const entry of changes) {
            (entry.originalName ? containers : items).set(entry.id, entry);
        }
        inventoryState = result;
        updateEquipment(result.equippedIds, result.carriedIds);
        return true;
    }

    function planMove(entry, destination, amount = entry.quantity) {
        if (!destination) return { issue: 'The destination is unavailable.' };
        if (entry.parentId === destination.id)
            return { issue: 'The item is already there.' };
        for (
            let store = destination;
            store;
            store = containers.get(store.parentId)
        ) {
            if (store.id === entry.id)
                return {
                    issue: 'A container cannot be placed inside itself or one of its sub-containers.',
                };
        }
        const isItem = 'quantity' in entry;
        const isPartial = isItem && amount < entry.quantity;
        const stack =
            isItem &&
            [...items.values()].find(
                (item) =>
                    item.parentId === destination.id &&
                    item.entryId === entry.entryId,
            );
        const hasNewStack = isPartial && !stack;
        const moved = {
            ...entry,
            id:
                stack?.id ??
                (hasNewStack ? `entry-${nextEntry + 1}` : entry.id),
            parentId: destination.id,
        };
        if (isItem) moved.quantity = amount + (stack?.quantity ?? 0);
        const changes = isPartial
            ? [{ ...entry, quantity: entry.quantity - amount }, moved]
            : [moved];
        const removedId = stack && !isPartial ? entry.id : undefined;
        return {
            ...inspectInventory(changes, removedId),
            changes,
            removedId,
            moved,
            hasNewStack,
        };
    }

    function artwork(icon) {
        if (icon === null)
            return '<span class="inventory-art inventory-art-placeholder" aria-hidden="true">✧</span>';
        const left = ((icon % 4) * 100) / 3;
        const top = (Math.floor(icon / 4) * 100) / 3;
        return (
            '<span class="inventory-art" aria-hidden="true" style="--art-x:' +
            left +
            '%;--art-y:' +
            top +
            '%"></span>'
        );
    }

    function capacity(store, isHidden = false) {
        if (store === offCharacter)
            return `<span class="inventory-storage-note">${storageDetail}</span>`;
        const weight = inventoryState.loads.get(store.id);
        return `<span class="inventory-capacity">
            <span>${pounds(weight)} <span class="inventory-capacity-limit">/ ${pounds(store.capacity)} lb</span></span>
            <progress max="${store.capacity}" value="${weight}" ${isHidden ? 'aria-hidden="true"' : 'aria-label="' + escapeHtml(store.name) + ' capacity" aria-valuetext="' + pounds(weight) + ' of ' + pounds(store.capacity) + ' pounds"'}></progress>
        </span>`;
    }

    function storageButton(store) {
        const parent = containers.get(store.parentId);
        return `<button type="button" class="inventory-store" data-inventory-action="select" data-destination="${store.id}" aria-pressed="${!isAllItems && store.id === activeId}">
            ${artwork(store.icon)}
            <span class="inventory-store-copy">
                <strong>${displayName(store)}</strong>
                ${parent && parent !== carried ? '<small>In ' + displayName(parent) + '</small>' : ''}
                ${capacity(store, true)}
            </span>
        </button>`;
    }

    function itemCard(entry) {
        const isContainer = Boolean(entry.originalName);
        const isEquipped = entry.parentId === carried.id;
        const isStored = inventoryState.storedIds.has(entry.id);
        const canToggleEquip =
            !isStored &&
            (isEquipped ||
                entry.category === 'weapon' ||
                entry.category === 'armor');
        const name = escapeHtml(entry.name);
        const parent = containers.get(entry.parentId);
        const details = isContainer
            ? 'data-inventory-action="select" data-destination="' +
              entry.id +
              '"'
            : 'data-entry="' +
              entry.entryId +
              '"' +
              (isStored ? ' data-stored' : '');
        return `<article class="inventory-item" draggable="true" data-stock-id="${entry.id}"${isContainer ? ' data-destination="' + entry.id + '"' : ''}>
            <span class="inventory-drag-handle" draggable="true" aria-hidden="true" title="Drag to another container">⠿</span>
            <button class="inventory-item-face" type="button" draggable="true" ${details} aria-label="${isContainer ? 'Open ' : 'Details for '}${name}">
                ${artwork(entry.icon)}
                ${isContainer ? '' : '<span class="inventory-quantity-mark">×' + entry.quantity + '</span>'}
                <strong>${displayName(entry)}</strong>
            </button>
            <div class="inventory-item-meta">
                ${isContainer ? capacity(entry) : '<span>' + pounds(ownWeight(entry)) + ' lb</span>'}
                ${canToggleEquip ? `<button class="inventory-equip" type="button" data-inventory-action="equip" aria-label="Equip ${name}" aria-pressed="${isEquipped}">${isEquipped ? 'Equipped' : 'Equip'}</button>` : ''}
            </div>
            ${isAllItems ? `<p class="inventory-location${isEquipped ? ' is-equipped' : ''}"><span class="sr-only">Location </span>${displayName(parent)}${isStored && parent !== offCharacter ? ' · Off-character' : ''}</p>` : ''}
            <div class="inventory-item-actions">
                <button type="button" class="outline inventory-move" data-inventory-action="move" aria-label="Move to for ${name}">Move to <span aria-hidden="true">↗</span></button>
                ${
                    isContainer
                        ? `<button type="button" class="outline inventory-rename" data-inventory-action="rename" aria-label="Rename ${name}">Rename</button>`
                        : `<div class="inventory-quantity">
                    <button type="button" class="compact" data-inventory-action="decrement" aria-label="Remove one ${name}" ${entry.quantity ? '' : 'disabled'}>−</button>
                    <button type="button" class="compact" data-inventory-action="increment" aria-label="Add one ${name}">+</button>
                </div>`
                }
            </div>
        </article>`;
    }

    function itemGrid(contents, query, category, empty) {
        const visible = contents.filter(
            (entry) =>
                (entry.name.toLowerCase().includes(query) ||
                    entry.originalName?.toLowerCase().includes(query)) &&
                (category === 'all' ||
                    (entry.category ?? 'container') === category),
        );
        return `<div class="inventory-grid">
            ${visible.length ? visible.map(itemCard).join('') : `<p class="inventory-empty">${contents.length ? 'No matching items.' : empty}</p>`}
        </div>`;
    }

    function pane(store, contents, query, category) {
        const name = escapeHtml(store.name);
        return `<section class="panel inventory-pane" data-destination="${store.id}" data-current="${store.id === activeId}" aria-label="${name} contents">
            <header class="inventory-pane-heading">
                ${artwork(store.icon)}
                <div class="inventory-pane-copy">
                    <h3>${displayName(store)}</h3>
                    ${capacity(store)}
                </div>
                ${
                    store.originalName
                        ? `<div class="inventory-pane-actions">
                    <button type="button" class="outline inventory-rename" data-inventory-action="rename" data-entry-id="${store.id}" aria-label="Rename ${name}">Rename</button>
                    <button type="button" class="outline inventory-remove" data-inventory-action="remove" data-entry-id="${store.id}" aria-label="Remove ${name}">Remove</button>
                </div>`
                        : ''
                }
            </header>
            ${itemGrid(
                contents.filter((entry) => entry.parentId === store.id),
                query,
                category,
                'Empty · drop items here',
            )}
        </section>`;
    }

    function renderPanes() {
        const query = search.value.trim().toLowerCase();
        const contents = stock();
        if (isAllItems) {
            allItems.innerHTML = itemGrid(
                contents,
                query,
                filter.value,
                'No items.',
            );
            return;
        }
        const compared = containers.get(comparedId);
        panes.innerHTML =
            pane(carried, contents, query, filter.value) +
            (compared ? pane(compared, contents, query, filter.value) : '');
        panes.dataset.comparing = String(Boolean(compared));
    }

    function render() {
        weightSummary.innerHTML = capacity(carried);
        stores.innerHTML = [...containers.values()].map(storageButton).join('');
        renderPanes();
    }

    function selectStorage(id) {
        activeId = id;
        if (id !== carried.id) comparedId = id;
    }

    function activateInventoryTab(tab) {
        isAllItems = tab.dataset.inventoryView === 'all';
        allItems.hidden = !isAllItems;
        panes.hidden = isAllItems;
        (isAllItems ? panes : allItems).replaceChildren();
        for (const option of tabs) {
            const isActive = option === tab;
            option.setAttribute('aria-selected', String(isActive));
            option.tabIndex = isActive ? 0 : -1;
        }
        render();
    }

    function focusStore() {
        stores
            .querySelector('[aria-pressed="true"]')
            ?.focus({ preventScroll: true });
    }

    function moveEntry(entry, destination, amount = entry.quantity) {
        const plan = planMove(entry, destination, amount);
        if (!applyInventoryChanges(plan.changes, plan.removedId, plan)) return;
        if (plan.hasNewStack) nextEntry += 1;
        const cardSelector = `[data-stock-id="${entry.id}"]`;
        const renderedView = isAllItems ? allItems : panes;
        const previous = renderedView
            .querySelector(cardSelector)
            ?.getBoundingClientRect();
        const wasEquipped = entry.parentId === carried.id;
        const isEquipped = destination === carried;
        if (!isAllItems) selectStorage(destination.id);
        render();

        const card = renderedView.querySelector(
            `[data-stock-id="${plan.moved.id}"]`,
        );
        card?.querySelector('[data-inventory-action="move"]')?.focus({
            preventScroll: true,
        });
        card?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (!reducedMotion.matches && card) {
            const next = card.getBoundingClientRect();
            const slide = (distance) => Math.max(-100, Math.min(100, distance));
            const transform = previous?.width
                ? `translate(${slide(previous.left - next.left)}px, ${slide(previous.top - next.top)}px) scale(.96)`
                : 'translateY(10px) scale(.96)';
            card.animate(
                [
                    { transform, opacity: 0.45 },
                    { transform: 'none', opacity: 1 },
                ],
                { duration: 280, easing: 'cubic-bezier(.2,.75,.25,1)' },
            );
        }
        const equipmentChange =
            isEquipped === wasEquipped
                ? ''
                : isEquipped
                  ? ' and equipped'
                  : ' and unequipped';
        const label =
            amount < entry.quantity ? `${amount} × ${entry.name}` : entry.name;
        notify(`${label} moved to ${destination.name}${equipmentChange}.`);
    }

    function showDialog(title, content, onChoose, dismissLabel = 'Cancel') {
        byId('inventory-dialog-title').textContent = title;
        dialogContent.innerHTML = content;
        dismiss.textContent = dismissLabel;
        dialog.returnValue = '';
        onDialogChoice = onChoose;
        dialog.showModal();
    }

    function showRestriction(message) {
        showDialog(
            'Inventory limit',
            `<p>${escapeHtml(message)}</p>`,
            undefined,
            'OK',
        );
    }

    dialog.addEventListener('close', () => {
        const choose = onDialogChoice;
        onDialogChoice = undefined;
        if (dialog.returnValue) choose?.(dialog.returnValue);
    });

    function choice(value, entry, detail) {
        return `<button type="submit" class="inventory-choice" value="${value}">
            ${artwork(entry.icon)}<span><strong>${displayName(entry)}</strong><small>${escapeHtml(detail)}</small></span>
        </button>`;
    }

    function chooseDestination(entry) {
        const isAdding = !entry.parentId;
        const candidates = [...containers.values()].filter(
            (store) => store.id !== entry.id && store.id !== entry.parentId,
        );
        const quantity =
            entry.quantity > 1
                ? `<div class="inventory-move-amount">
            <label for="inventory-move-quantity">Quantity to move</label>
            <input type="number" id="inventory-move-quantity" inputmode="numeric" required min="1" max="${entry.quantity}" value="${entry.quantity}">
        </div>`
                : '';
        showDialog(
            `${isAdding ? 'Place' : 'Move'} ${entry.name} ${isAdding ? 'in…' : 'to…'}`,
            candidates.length
                ? quantity +
                      candidates
                          .map((store) => {
                              const storage =
                                  store === offCharacter
                                      ? storageDetail
                                      : `${pounds(inventoryState.loads.get(store.id))} / ${pounds(store.capacity)} lb`;
                              const change =
                                  store === carried
                                      ? 'Equip'
                                      : entry.parentId === carried.id
                                        ? 'Unequip'
                                        : '';
                              return choice(
                                  store.id,
                                  store,
                                  [storage, change].filter(Boolean).join(' · '),
                              );
                          })
                          .join('')
                : '<p>Add another container to move this item.</p>',
            (id) => {
                if (!isAdding) {
                    moveEntry(
                        entry,
                        containers.get(id),
                        byId('inventory-move-quantity')?.valueAsNumber,
                    );
                    return;
                }
                if (!applyInventoryChanges([{ ...entry, parentId: id }]))
                    return;
                nextEntry += 1;
                selectStorage(entry.id);
                activateInventoryTab(tabs[1]);
                focusStore();
                notify(`${entry.name} added.`);
            },
        );
    }

    function addContainer() {
        showDialog(
            'Add container',
            Object.entries(types)
                .map(([key, type]) =>
                    choice(
                        key,
                        type,
                        `${pounds(type.capacity)} lb capacity · ${pounds(type.tare)} lb empty`,
                    ),
                )
                .join(''),
            (key) => {
                const type = types[key];
                chooseDestination({
                    ...type,
                    id: `entry-${nextEntry + 1}`,
                    name: type.originalName,
                });
            },
        );
    }

    function renameContainer(store) {
        const original = escapeHtml(store.originalName);
        showDialog(
            `Rename ${store.name}`,
            `<label class="inventory-name-field" for="inventory-container-name">Container name</label>
             <input type="text" class="inventory-name-input" id="inventory-container-name" maxlength="56" value="${escapeHtml(store.name)}" placeholder="${original}" aria-describedby="inventory-rename-hint" autofocus>
             <p class="inventory-rename-hint" id="inventory-rename-hint">Leave blank to use ${original}.</p>
             <button class="outline primary inventory-confirm" type="submit" value="save">Save name</button>`,
            () => {
                const name =
                    byId('inventory-container-name').value.trim() ||
                    store.originalName;
                if (name === store.name) return;
                store.name = name;
                render();
                const rendered = isAllItems ? allItems : panes;
                rendered
                    .querySelector(
                        `button[data-inventory-action="rename"][data-entry-id="${store.id}"], [data-stock-id="${store.id}"] button[data-inventory-action="rename"]`,
                    )
                    ?.focus({ preventScroll: true });
                notify(`Container renamed to ${name}.`);
            },
        );
    }

    function removeContainer(store) {
        const contents = stock().filter((entry) => entry.parentId === store.id);
        const parent = containers.get(store.parentId);
        showDialog(
            `Remove ${store.name}?`,
            `<p>${contents.length ? 'Its contents will move to ' + escapeHtml(parent.name) + '.' : 'This container is empty.'}</p>
             <button class="outline inventory-confirm" type="submit" value="remove">Remove container</button>`,
            () => {
                const changes = contents.map((entry) => ({
                    ...entry,
                    parentId: parent.id,
                }));
                if (!applyInventoryChanges(changes, store.id)) return;
                if (comparedId === store.id) comparedId = undefined;
                selectStorage(parent.id);
                comparedId ??= [...containers.values()].find(
                    (entry) => entry.originalName,
                )?.id;
                render();
                focusStore();
                notify(`${store.name} removed.`);
            },
        );
    }

    view.addEventListener('click', (event) => {
        const button = event.target.closest(
            'button[data-inventory-action], button[data-inventory-view]',
        );
        if (!button) return;
        const {
            inventoryAction: action,
            inventoryView,
            destination,
            entryId,
        } = button.dataset;
        if (inventoryView) {
            activateInventoryTab(button);
            return;
        }
        if (action === 'add') {
            addContainer();
            return;
        }
        if (action === 'select') {
            selectStorage(destination);
            if (isAllItems) activateInventoryTab(tabs[1]);
            else render();
            focusStore();
            return;
        }

        const entry = findEntry(
            entryId ?? button.closest('[data-stock-id]')?.dataset.stockId,
        );
        if (!entry) return;
        if (action === 'move') chooseDestination(entry);
        else if (action === 'rename') renameContainer(entry);
        else if (action === 'remove') removeContainer(entry);
        else if (action === 'equip') {
            if (entry.parentId === carried.id) chooseDestination(entry);
            else moveEntry(entry, carried);
        } else if (action === 'increment' || action === 'decrement') {
            const isIncreasing = action === 'increment';
            const quantity = Math.max(
                0,
                entry.quantity + (isIncreasing ? 1 : -1),
            );
            if (!applyInventoryChanges([{ ...entry, quantity }])) return;
            render();
            const next = (isAllItems ? allItems : panes).querySelector(
                `[data-stock-id="${entry.id}"] [data-inventory-action="${action}"]`,
            );
            if (next?.disabled)
                next.parentElement
                    .querySelector('[data-inventory-action="increment"]')
                    .focus({ preventScroll: true });
            else next?.focus({ preventScroll: true });
        }
    });

    tabs[0].parentElement.addEventListener('keydown', (event) => {
        const current = tabs.indexOf(event.target);
        if (current < 0) return;
        const next = {
            ArrowLeft: 1 - current,
            ArrowRight: 1 - current,
            Home: 0,
            End: 1,
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        activateInventoryTab(tabs[next]);
        tabs[next].focus();
    });

    function clearTarget() {
        dropTarget?.classList.remove('is-drop-ready', 'is-drop-blocked');
        dropTarget = undefined;
    }

    view.addEventListener('dragstart', (event) => {
        const card = event.target.closest('[data-stock-id]');
        if (!card) return;
        draggedId = card.dataset.stockId;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', draggedId);
    });

    view.addEventListener('dragover', (event) => {
        if (!draggedId) return;
        const target = event.target.closest('[data-destination]');
        if (!target) return;
        event.preventDefault();
        if (dropTarget !== target) {
            clearTarget();
            dropTarget = target;
            const { issue } = planMove(
                findEntry(draggedId),
                containers.get(target.dataset.destination),
            );
            target.classList.add(issue ? 'is-drop-blocked' : 'is-drop-ready');
        }
        // Keep blocked drop targets reachable so the drop can explain the rule.
        event.dataTransfer.dropEffect = 'move';
    });

    view.addEventListener('dragleave', (event) => {
        if (dropTarget && !dropTarget.contains(event.relatedTarget))
            clearTarget();
    });

    view.addEventListener('drop', (event) => {
        if (!draggedId) return;
        const target = event.target.closest('[data-destination]');
        const entry = findEntry(draggedId);
        draggedId = undefined;
        clearTarget();
        if (!target || !entry) return;
        event.preventDefault();
        moveEntry(entry, containers.get(target.dataset.destination));
    });

    view.addEventListener('dragend', () => {
        draggedId = undefined;
        clearTarget();
    });

    search.addEventListener('input', renderPanes);
    filter.addEventListener('change', renderPanes);
    inventoryState = inspectInventory();
    updateEquipment(inventoryState.equippedIds, inventoryState.carriedIds);
    render();
};
