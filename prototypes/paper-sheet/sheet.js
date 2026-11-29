const doc = globalThis.document;
const byId = (id) => doc.getElementById(id);

// These values are fixtures for reviewing the layout and interactions.
const abilities = [
    ['Strength', 10, 0, 3, true, [['Athletics', 0]]],
    [
        'Dexterity',
        16,
        3,
        6,
        true,
        [
            ['Acrobatics', 3],
            ['Sleight of Hand', 6, true],
            ['Stealth', 6, true],
        ],
    ],
    ['Constitution', 14, 2, 2, false, []],
    [
        'Intelligence',
        12,
        1,
        1,
        false,
        [
            ['Arcana', 1],
            ['History', 1],
            ['Investigation', 1],
            ['Nature', 4, true],
            ['Religion', 1],
        ],
    ],
    [
        'Wisdom',
        16,
        3,
        3,
        false,
        [
            ['Animal Handling', 3],
            ['Insight', 3],
            ['Medicine', 3],
            ['Perception', 6, true],
            ['Survival', 6, true],
        ],
    ],
    [
        'Charisma',
        8,
        -1,
        -1,
        false,
        [
            ['Deception', -1],
            ['Intimidation', -1],
            ['Performance', -1],
            ['Persuasion', 2, true],
        ],
    ],
];

const entries = {
    longbow: [
        'Longbow',
        'Martial ranged weapon',
        'Liora carries a yew longbow with a faded silver inlay. Its attack and damage are shown separately on the Combat panel.',
        'Use',
    ],
    shortsword: [
        'Shortsword',
        'Martial melee weapon',
        'A plain blade kept sharp for close quarters.',
        'Use',
    ],
    'fire-bolt': [
        'Fire Bolt',
        'Cantrip · High Elf',
        'A bright cinder streaks toward a target. The Combat panel shows its attack and damage.',
        'Cast',
    ],
    'favored-enemy': [
        'Favored Enemy',
        'Ranger feature',
        'The ranger has extra castings of Hunter’s Mark. The sheet keeps their remaining uses next to the feature.',
        'Use',
    ],
    'dread-ambusher': [
        'Dread Ambusher',
        'Gloom Stalker feature',
        'Liora is trained to seize the first opening when a fight breaks out.',
        'Use',
    ],
    'extra-attack': [
        'Extra Attack',
        'Ranger feature',
        'A reminder to check for a second attack when taking the Attack action.',
    ],
    darkvision: [
        'Darkvision',
        'High Elf trait',
        'Liora can make out shapes in darkness within 60 feet.',
    ],
    'fey-ancestry': [
        'Fey Ancestry',
        'High Elf trait',
        'Liora is particularly resistant to the Charmed condition.',
    ],
    lucky: [
        'Lucky',
        'Origin feat',
        'A small pool of luck points to call on at a decisive moment.',
        'Use',
    ],
    sharpshooter: [
        'Sharpshooter',
        'General feat',
        'Training for difficult ranged shots, especially when a target has cover.',
    ],
    'short-rest': [
        'Short Rest',
        'Recovery',
        'Review the hit dice and resources you would spend or recover on a short rest.',
        'Rest',
    ],
    'long-rest': [
        'Long Rest',
        'Recovery',
        'Review the hit points and resources you would recover on a long rest.',
        'Rest',
    ],
    'hunters-mark': [
        'Hunter’s Mark',
        'Level 1 · Concentration',
        'Mark a quarry to help track it and deal extra damage when you hit.',
        'Cast',
    ],
    goodberry: [
        'Goodberry',
        'Level 1',
        'A handful of enchanted berries for the next stretch of road.',
        'Cast',
    ],
    'cure-wounds': [
        'Cure Wounds',
        'Level 1',
        'Restore hit points to a creature you can touch.',
        'Cast',
    ],
    'pass-without-trace': [
        'Pass without Trace',
        'Level 2 · Concentration',
        'A veil that helps the party move through a place without being detected.',
        'Cast',
    ],
    'lesser-restoration': [
        'Lesser Restoration',
        'Level 2',
        'Help a creature shake off a debilitating condition.',
        'Cast',
    ],
    'studded-leather': [
        'Studded Leather',
        'Light armor',
        'Dark leather reinforced with close rows of metal studs.',
    ],
    arrows: [
        'Arrows',
        'Ammunition',
        'Straight cedar shafts with dark feather fletching.',
    ],
    bedroll: [
        'Bedroll',
        'Adventuring gear',
        'A wool blanket and a waxed groundsheet, rolled together for travel.',
    ],
    'healing-potion': [
        'Potion of Healing',
        'Consumable',
        'A stoppered vial of red liquid kept in a side pouch.',
        'Use',
    ],
    rope: [
        'Hempen Rope',
        'Adventuring gear',
        'Fifty feet of coiled hemp rope.',
    ],
    lantern: [
        'Hooded Lantern',
        'Adventuring gear',
        'A brass lantern with a shutter to hide its flame.',
    ],
    rations: [
        'Trail Rations',
        'Consumable',
        'One day of dried food wrapped in waxed cloth.',
    ],
    waterskin: [
        'Waterskin',
        'Adventuring gear',
        'A leather flask filled with water.',
    ],
    compass: [
        'Trail Compass',
        'Adventuring gear',
        'A small brass compass with a hinged cover.',
    ],
    shield: ['Shield', 'Shield', 'A wooden shield with a steel rim.'],
    dagger: [
        'Dagger',
        'Simple melee weapon',
        'A short blade with a leather grip.',
        'Use',
    ],
    handaxe: [
        'Handaxe',
        'Simple melee weapon',
        'A compact axe with a wooden handle.',
        'Use',
    ],
    greataxe: [
        'Greataxe',
        'Two-Handed weapon',
        'A heavy axe with a long haft.',
        'Use',
    ],
    longsword: [
        'Longsword',
        'Versatile weapon',
        'A straight blade with a two-handed grip.',
        'Use',
    ],
    'travelers-clothes': [
        'Traveler’s Clothes',
        'Clothes',
        'A sturdy shirt and trousers for travel.',
    ],
    'leather-belt': ['Leather Belt', 'Belt', 'A belt with a brass buckle.'],
    'iron-helmet': ['Iron Helmet', 'Helmet', 'A close-fitting iron helmet.'],
    'travel-boots': ['Travel Boots', 'Boots', 'Sturdy boots with worn soles.'],
    'silver-ring': ['Silver Ring', 'Ring', 'A plain silver band.'],
    'travel-cloak': [
        'Travel Cloak',
        'Cloak',
        'An oiled cloak with a deep hood.',
    ],
    'amber-amulet': ['Amber Amulet', 'Amulet', 'An amber pendant on a cord.'],
    'leather-gloves': [
        'Leather Gloves',
        'Gloves',
        'A pair of soft leather gloves.',
    ],
    'leather-bracers': [
        'Leather Bracers',
        'Bracers',
        'Leather guards worn on the forearms.',
    ],
    quiver: ['Quiver', 'Ammunition container', 'A leather case for arrows.'],
    'arcane-crystal': [
        'Arcane Crystal',
        'Spellcasting focus',
        'A small crystal used as an Arcane Focus.',
    ],
    'spell-scroll': [
        'Spell Scroll',
        'Consumable',
        'A vellum scroll tied with thread.',
    ],
};

const spells = [
    ['fire-bolt', '0', 'Action · 120 ft', 'Always'],
    ['hunters-mark', '1', 'Bonus action · 90 ft · Concentration', 'Always'],
    ['goodberry', '1', 'Action · Touch', 'Prepared'],
    ['cure-wounds', '1', 'Action · Touch', 'Prepared'],
    ['pass-without-trace', '2', 'Action · Self · Concentration', 'Prepared'],
    ['lesser-restoration', '2', 'Bonus action · Touch', 'Prepare'],
];

function signed(value) {
    return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

function skillRow(name, modifier, isProficient, rollName = name) {
    return `<button type="button" class="skill" data-roll="${rollName}|${modifier}" aria-label="Roll ${rollName}, ${signed(modifier)}${isProficient ? ', proficient' : ''}">
        <span class="skill-dot${isProficient ? ' is-proficient' : ''}" aria-hidden="true"></span>
        <span>${name}</span><strong>${signed(modifier)}</strong>
    </button>`;
}

// Templates below interpolate only the fixture values above.
function abilityCard([name, score, modifier, save, isProficient, skills]) {
    return `
    <section class="ability">
        <header class="ability-header"><h3>${name}</h3><span class="ability-score" aria-label="Score ${score}">${score}</span></header>
        <button type="button" class="ability-modifier" data-roll="${name} check|${modifier}" aria-label="Roll ${name} check, ${signed(modifier)}">
            <strong>${signed(modifier)}</strong><span>Modifier</span>
        </button>
        <div class="skill-list">
            ${skillRow('Saving Throw', save, isProficient, `${name} saving throw`)}
            ${skills.map(([skill, bonus, isSkilled]) => skillRow(skill, bonus, isSkilled)).join('')}
        </div>
    </section>`;
}

byId('abilities').innerHTML = [abilities.slice(0, 3), abilities.slice(3)]
    .map(
        (column) =>
            `<div class="ability-stack">${column.map(abilityCard).join('')}</div>`,
    )
    .join('');

byId('spell-list').innerHTML = spells
    .map(([id, level, meta, preparation]) => {
        const [name] = entries[id];
        const canPrepare = preparation !== 'Always';
        return `<div class="collection-row" data-filter-key="${level}" data-search="${name.toLowerCase()}">
            <button class="text-button" type="button" data-entry="${id}"><strong>${name}</strong><small>${level === '0' ? 'Cantrip' : `Level ${level}`} · ${meta}</small></button>
            <div class="row-tools">
                ${canPrepare ? `<button type="button" class="outline${preparation === 'Prepared' ? ' is-on' : ''}" data-prepare aria-label="Prepare ${name}" aria-pressed="${preparation === 'Prepared'}">${preparation}</button>` : '<span class="eyebrow">Always</span>'}
                <button type="button" class="roll-chip" data-preview="Cast" data-entry-name="${name}">Cast</button>
            </div>
        </div>`;
    })
    .join('');

function makePips(id, count, active, label) {
    const group = byId(id);
    group.innerHTML = Array.from(
        { length: count },
        (_, index) =>
            `<button class="pip" type="button" data-pip aria-pressed="${index < active}" aria-label="${label} ${index + 1}"></button>`,
    ).join('');
}

makePips('hit-dice', 7, 5, 'Hit die');
makePips('saves', 3, 0, 'Success');
makePips('failures', 3, 0, 'Failure');
makePips('slots-1', 4, 3, 'Level 1 slot');
makePips('slots-2', 3, 2, 'Level 2 slot');

const views = [...doc.querySelectorAll('.tabs [role="tab"]')];
const themes = doc.querySelectorAll('[data-theme-choice]');
const hp = byId('hp');
const hpMeter = byId('hp-meter');
const dialog = byId('entry-dialog');
const feedback = byId('feedback');
let feedbackTimeout;

function setTheme(theme) {
    doc.documentElement.dataset.theme = theme;
    for (const option of themes) {
        option.setAttribute(
            'aria-pressed',
            String(option.dataset.themeChoice === theme),
        );
    }
}

try {
    if (globalThis.localStorage.getItem('paper-sheet-design-theme') === 'dark')
        setTheme('dark');
} catch {
    // Theme switching still works when local files cannot access storage.
}

function activateView(tab) {
    for (const view of views) {
        const isActive = view === tab;
        view.setAttribute('aria-selected', String(isActive));
        view.tabIndex = isActive ? 0 : -1;
        byId(view.getAttribute('aria-controls')).hidden = !isActive;
    }
}

doc.querySelector('.tabs').addEventListener('keydown', (event) => {
    const current = views.indexOf(event.target);
    if (current < 0) return;
    const last = views.length - 1;
    const next = {
        ArrowLeft: current === 0 ? last : current - 1,
        ArrowRight: current === last ? 0 : current + 1,
        Home: 0,
        End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    activateView(views[next]);
    views[next].focus();
});

byId('sheet-width').addEventListener('change', (event) => {
    const { value } = event.target;
    const { style } = byId('folio');
    if (value === 'fit') style.removeProperty('--sheet-width');
    else style.setProperty('--sheet-width', `${value}px`);
});

function connectFilter(listId, inputId, filterId, emptyId) {
    const rows = byId(listId).children;
    const search = byId(inputId);
    const filter = byId(filterId);
    const update = () => {
        const query = search.value.trim().toLowerCase();
        let count = 0;
        for (const row of rows) {
            row.hidden =
                !row.dataset.search.includes(query) ||
                (filter.value !== 'all' &&
                    row.dataset.filterKey !== filter.value);
            if (!row.hidden) count += 1;
        }
        byId(emptyId).hidden = count > 0;
    };
    search.addEventListener('input', update);
    filter.addEventListener('change', update);
}

connectFilter('spell-list', 'spell-search', 'spell-filter', 'no-spells');

function commitHp() {
    const input = hp.value.trim().replace(/^−/, '-');
    if (/^[+-]?[0-9]+$/.test(input)) {
        const amount = Number(input);
        if (Number.isSafeInteger(amount)) {
            const isDelta = input.startsWith('+') || input.startsWith('-');
            const next = isDelta ? hpMeter.value + amount : amount;
            hpMeter.value = Math.max(0, Math.min(hpMeter.max, next));
            hpMeter.textContent = `${hpMeter.value} of ${hpMeter.max}`;
        }
    }
    hp.value = String(hpMeter.value);
}

hp.addEventListener('blur', commitHp);
hp.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    hp.blur();
});

byId('temp-hp').addEventListener('change', (event) => {
    event.target.value = Math.max(0, event.target.valueAsNumber || 0);
});

const characterName = byId('character-name');
const editName = byId('edit-name');

function commitName() {
    characterName.textContent =
        editName.value.trim() || characterName.textContent;
    editName.value = characterName.textContent;
}

editName.addEventListener('change', commitName);
editName.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') editName.blur();
});

function setPressed(button, isPressed) {
    button.setAttribute('aria-pressed', String(isPressed));
}

function togglePressed(button) {
    const isPressed = button.getAttribute('aria-pressed') !== 'true';
    setPressed(button, isPressed);
    return isPressed;
}

function notify(message) {
    globalThis.clearTimeout(feedbackTimeout);
    feedback.textContent = message;
    feedbackTimeout = globalThis.setTimeout(() => {
        feedback.textContent = '';
    }, 4300);
}

function showEntry(id, isStored) {
    const [name, type, description, action] = entries[id];
    byId('dialog-title').textContent = name;
    byId('dialog-type').textContent = type;
    byId('dialog-description').textContent = description;
    const actions = byId('dialog-actions');
    actions.replaceChildren();
    for (const label of action && !isStored ? [action, 'Chat'] : ['Chat']) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = label === 'Chat' ? 'outline' : 'outline primary';
        button.textContent = label;
        button.dataset.preview = label;
        button.dataset.entryName = name;
        actions.append(button);
    }
    dialog.showModal();
}

function rollDice(sides, count) {
    return Array.from(
        { length: count },
        () => 1 + Math.floor(Math.random() * sides),
    );
}

doc.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { dataset, id } = button;

    if (dataset.themeChoice) {
        setTheme(dataset.themeChoice);
        try {
            globalThis.localStorage.setItem(
                'paper-sheet-design-theme',
                dataset.themeChoice,
            );
        } catch {
            // Storage is optional in the standalone preview.
        }
    } else if (views.includes(button)) {
        activateView(button);
    } else if (id === 'mode') {
        const isEditing = togglePressed(button);
        commitName();
        characterName.hidden = isEditing;
        editName.closest('label').hidden = !isEditing;
        button.querySelector('[data-mode-label]').textContent = isEditing
            ? 'Edit mode'
            : 'Play mode';
    } else if (id === 'inspiration') {
        const isInspired = togglePressed(button);
        button.querySelector('small').textContent = isInspired
            ? 'Available'
            : 'Spent';
    } else if (id === 'concentration') {
        const isConcentrating = togglePressed(button);
        button.querySelector('small').textContent = isConcentrating
            ? 'Hunter’s Mark'
            : 'Inactive';
    } else if (dataset.hpStep) {
        // Apply any open draft first, then use the same blur path for the step.
        hp.blur();
        hp.focus({ preventScroll: true });
        hp.value = dataset.hpStep;
        hp.blur();
        button.focus({ preventScroll: true });
    } else if ('pip' in dataset) {
        togglePressed(button);
        const group = button.parentElement;
        if (group.id.startsWith('slots-')) {
            const level = group.id.split('-')[1];
            const count = group.querySelectorAll(
                '[aria-pressed="true"]',
            ).length;
            doc.querySelector(`[data-slot-count="${level}"]`).textContent =
                `${count} / ${group.children.length}`;
        }
    } else if ('prepare' in dataset) {
        const isOn = togglePressed(button);
        button.classList.toggle('is-on', isOn);
        button.textContent = isOn ? 'Prepared' : 'Prepare';
    } else if (dataset.entry) {
        showEntry(dataset.entry, 'stored' in dataset);
    } else if (dataset.preview) {
        if (dialog.open) dialog.close();
        notify(`${dataset.preview} · ${dataset.entryName} · Preview`);
    } else if (dataset.roll || dataset.damage) {
        const [label, first, second, third] = (
            dataset.roll ?? dataset.damage
        ).split('|');
        const modifier = Number(dataset.roll ? first : second);
        const rolls = rollDice(
            dataset.roll ? 20 : Number(first),
            Number(third ?? 1),
        );
        const total = rolls.reduce((sum, roll) => sum + roll, modifier);
        notify(`${label}: ${total} (${rolls.join(' + ')} ${signed(modifier)})`);
    }
});

const weaponRows = doc.querySelectorAll('[data-weapon]');
const armorClass = byId('armor-class');
const attunedItems = byId('attuned-items');
const dexterityModifier = abilities.find(([name]) => name === 'Dexterity')[2];

globalThis.initializePaperInventory(
    entries,
    notify,
    (equippedIds, carriedIds) => {
        const baseArmorClass = equippedIds.has('studded-leather') ? 12 : 10;
        const shieldBonus = equippedIds.has('shield') ? 2 : 0;
        armorClass.textContent =
            baseArmorClass + dexterityModifier + shieldBonus;
        attunedItems.textContent = carriedIds.has('silver-ring') ? '1' : '0';
        for (const row of weaponRows)
            row.hidden = !equippedIds.has(row.dataset.weapon);
    },
);
