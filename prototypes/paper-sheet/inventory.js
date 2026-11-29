globalThis.initializePaperInventory = function initializePaperInventory(
    entries,
    notify,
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
    const reducedMotion = globalThis.matchMedia(
        '(prefers-reduced-motion: reduce)',
    );

    const carried = {
        id: 'carried',
        name: 'Carried gear',
        capacity: 15000,
        icon: 11,
    };
    const types = {
        backpack: {
            originalName: 'Backpack',
            tare: 500,
            capacity: 3000,
            icon: 9,
        },
        pouch: { originalName: 'Pouch', tare: 100, capacity: 600, icon: 10 },
    };
    const containers = new Map([
        [carried.id, carried],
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
    ]);
    // Store mock weights in hundredths of a pound so an exact capacity stays valid.
    const items = new Map(
        [
            ['longbow', 'weapon', 200, 1, 0, carried.id],
            ['shortsword', 'weapon', 200, 1, 1, carried.id],
            ['studded-leather', 'armor', 1300, 1, 2, carried.id],
            ['arrows', 'gear', 5, 20, 3, carried.id],
            ['waterskin', 'gear', 500, 1, 12, carried.id],
            ['bedroll', 'gear', 700, 1, 4, 'trail-backpack'],
            ['rope', 'gear', 500, 1, 6, 'trail-backpack'],
            ['lantern', 'gear', 200, 1, 7, 'trail-backpack'],
            ['rations', 'consumable', 200, 3, 8, 'trail-backpack'],
            ['healing-potion', 'consumable', 50, 2, 5, 'belt-pouch'],
            ['compass', 'gear', 50, 1, 13, 'belt-pouch'],
        ].map(([id, category, unitWeight, quantity, icon, parentId]) => [
            id,
            {
                id,
                category,
                unitWeight,
                quantity,
                icon,
                parentId,
                name: entries[id][0],
            },
        ]),
    );

    let activeId = carried.id;
    let isAllItems = true;
    let comparedId = 'trail-backpack';
    let nextContainer = 1;
    let loads = new Map();
    let onDialogChoice;
    let draggedId;
    let dropTarget;

    const pounds = (weight) =>
        (weight / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const findEntry = (id) => items.get(id) ?? containers.get(id);
    const entryWeight = (entry) =>
        'quantity' in entry
            ? entry.unitWeight * entry.quantity
            : entry.tare + loads.get(entry.id);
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

    function storagePath(id) {
        const path = [];
        for (
            let store = containers.get(id);
            store;
            store = containers.get(store.parentId)
        ) {
            path.push(store.id);
        }
        return path;
    }

    function measureLoads() {
        loads = new Map([...containers.keys()].map((id) => [id, 0]));
        for (const entry of items.values()) {
            for (const id of storagePath(entry.parentId)) {
                loads.set(
                    id,
                    loads.get(id) + entry.unitWeight * entry.quantity,
                );
            }
        }
        for (const store of containers.values()) {
            for (const id of storagePath(store.parentId)) {
                loads.set(id, loads.get(id) + store.tare);
            }
        }
    }

    function moveIssue(entry, destination) {
        if (!destination) return 'Destination is unavailable';
        if (entry.parentId === destination.id) return 'Already here';
        const destinationPath = storagePath(destination.id);
        if (destinationPath.includes(entry.id))
            return 'Cannot move inside this container';
        const previousPath = storagePath(entry.parentId);
        const weight = entryWeight(entry);
        const full = fullStorage(
            destinationPath.filter((id) => !previousPath.includes(id)),
            weight,
        );
        return full ? containers.get(full).name + ' has no room' : '';
    }

    function fullStorage(path, weight) {
        return path.find(
            (id) => loads.get(id) + weight > containers.get(id).capacity,
        );
    }

    function artwork(icon) {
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
        const weight = loads.get(store.id);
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
        const canToggleEquip =
            isEquipped ||
            entry.category === 'weapon' ||
            entry.category === 'armor';
        const name = escapeHtml(entry.name);
        const parent = containers.get(entry.parentId);
        const details = isContainer
            ? 'data-inventory-action="select" data-destination="' +
              entry.id +
              '"'
            : 'data-entry="' + entry.id + '"';
        return `<article class="inventory-item" draggable="true" data-stock-id="${entry.id}"${isContainer ? ' data-destination="' + entry.id + '"' : ''}>
            <span class="inventory-drag-handle" draggable="true" aria-hidden="true" title="Drag to another container">⠿</span>
            <button class="inventory-item-face" type="button" draggable="true" ${details} aria-label="${isContainer ? 'Open ' : 'Details for '}${name}">
                ${artwork(entry.icon)}
                ${isContainer ? '' : '<span class="inventory-quantity-mark">×' + entry.quantity + '</span>'}
                <strong>${displayName(entry)}</strong>
            </button>
            <div class="inventory-item-meta">
                ${isContainer ? capacity(entry) : '<span>' + pounds(entryWeight(entry)) + ' lb</span>'}
                ${canToggleEquip ? `<button class="inventory-equip" type="button" data-inventory-action="equip" aria-label="Equip ${name}" aria-pressed="${isEquipped}">${isEquipped ? 'Equipped' : 'Equip'}</button>` : ''}
            </div>
            ${isAllItems ? `<p class="inventory-location${isEquipped ? ' is-equipped' : ''}"><span class="sr-only">Location </span>${displayName(parent)}</p>` : ''}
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

    function moveEntry(entry, destination) {
        const issue = moveIssue(entry, destination);
        if (issue) {
            notify(issue);
            return;
        }

        const cardSelector = `[data-stock-id="${entry.id}"]`;
        const renderedView = isAllItems ? allItems : panes;
        const previous = renderedView
            .querySelector(cardSelector)
            ?.getBoundingClientRect();
        const wasEquipped = entry.parentId === carried.id;
        const isEquipped = destination === carried;
        entry.parentId = destination.id;
        if (!isAllItems) selectStorage(destination.id);
        measureLoads();
        render();

        const card = renderedView.querySelector(cardSelector);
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
        notify(`${entry.name} moved to ${destination.name}${equipmentChange}.`);
    }

    function showDialog(title, content, onChoose) {
        byId('inventory-dialog-title').textContent = title;
        dialogContent.innerHTML = content;
        dialog.returnValue = '';
        onDialogChoice = onChoose;
        dialog.showModal();
    }

    dialog.addEventListener('close', () => {
        const choose = onDialogChoice;
        onDialogChoice = undefined;
        if (dialog.returnValue) choose?.(dialog.returnValue);
    });

    function choice(value, entry, detail, isDisabled = false) {
        return `<button type="submit" class="inventory-choice" value="${value}" ${isDisabled ? 'disabled' : ''}>
            ${artwork(entry.icon)}<span><strong>${displayName(entry)}</strong><small>${escapeHtml(detail)}</small></span>
        </button>`;
    }

    function chooseDestination(entry) {
        const candidates = [...containers.values()].filter(
            (store) => store.id !== entry.id && store.id !== entry.parentId,
        );
        showDialog(
            `Move ${entry.name} to…`,
            candidates.length
                ? candidates
                      .map((store) => {
                          const issue = moveIssue(entry, store);
                          const weight = `${pounds(loads.get(store.id))} / ${pounds(store.capacity)} lb`;
                          const change =
                              store === carried
                                  ? 'Equip'
                                  : entry.parentId === carried.id
                                    ? 'Unequip'
                                    : '';
                          return choice(
                              store.id,
                              store,
                              [weight, issue || change]
                                  .filter(Boolean)
                                  .join(' · '),
                              Boolean(issue),
                          );
                      })
                      .join('')
                : '<p>Add another container to move this item.</p>',
            (id) => moveEntry(entry, containers.get(id)),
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
                        loads.get(carried.id) + type.tare > carried.capacity,
                    ),
                )
                .join(''),
            (key) => {
                const type = types[key];
                const id = `container-${++nextContainer}`;
                const name = type.originalName;
                containers.set(id, { ...type, id, name, parentId: carried.id });
                selectStorage(id);
                measureLoads();
                activateInventoryTab(tabs[1]);
                focusStore();
                notify(`${name} added.`);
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
                for (const item of contents) item.parentId = parent.id;
                containers.delete(store.id);
                if (comparedId === store.id) comparedId = undefined;
                selectStorage(parent.id);
                comparedId ??= [...containers.values()].find(
                    (entry) => entry.originalName,
                )?.id;
                measureLoads();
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
            if (isIncreasing) {
                const full = fullStorage(
                    storagePath(entry.parentId),
                    entry.unitWeight,
                );
                if (full) {
                    notify(`${containers.get(full).name} has no room.`);
                    return;
                }
            }
            entry.quantity = Math.max(
                0,
                entry.quantity + (isIncreasing ? 1 : -1),
            );
            measureLoads();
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
        dropTarget?.classList.remove('is-drop-ready');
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
            target.classList.toggle(
                'is-drop-ready',
                !moveIssue(
                    findEntry(draggedId),
                    containers.get(target.dataset.destination),
                ),
            );
        }
        event.dataTransfer.dropEffect = target.classList.contains(
            'is-drop-ready',
        )
            ? 'move'
            : 'none';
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
    measureLoads();
    render();
};
