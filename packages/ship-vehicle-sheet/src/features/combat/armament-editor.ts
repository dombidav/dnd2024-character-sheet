import {
    ask,
    decimal,
    field,
    integer,
    quantityAt,
    text,
    confirmLoadChange,
} from '../ship-manifest/ship-editor.ts';
import {
    type FieldChoice,
    type ShipApplication,
    type ShipChange,
    type ShipState,
} from '../ship-manifest/ship.types.js';
import {
    getCombat,
    prepareWeaponFire,
    weaponDamage,
    weaponProfiles,
} from './combat-state.ts';
import {
    type ShipCombat,
    type ShipWeapon,
    type WeaponKind,
    type WeaponShot,
} from './combat.types.js';

const payloads = [
    'Standard',
    'Chain Shot',
    'Grapeshot',
    'Incendiary Bolt',
    'Grappling Bolt',
] as const;
const presets = {
    Cannon: {
        name: 'Light Cannon',
        hp: 75,
        ac: 19,
        kg: 1000,
        damage: '4d10',
        type: 'Bludgeoning',
        normal: 300,
        long: 1200,
    },
    Ballista: {
        name: 'Light Ballista',
        hp: 50,
        ac: 15,
        kg: 200,
        damage: '2d10',
        type: 'Piercing',
        normal: 120,
        long: 480,
    },
} as const;

function select(
    name: string,
    label: string,
    value: string,
    choices: FieldChoice[],
    isRequired = false,
) {
    return field(name, label, value, { kind: 'select', choices, isRequired });
}

function formula(data: FormData, key: string, fallback = ''): string {
    const value = text(data, key) || fallback;
    if (value && !foundry.dice.Roll.validate(value))
        throw new Error(`Invalid Foundry roll formula: ${value}.`);
    return value;
}

const watched = [
    'combat',
    'ship',
    'cargo',
    'crew',
    'rations',
    'maintenance',
] as const;

function change(
    next: ShipCombat,
    summary: string,
    detail: string,
    isGmOnly = false,
): ShipChange {
    return {
        scope: 'combat',
        watched,
        summary,
        detail,
        isGmOnly,
        update: { 'system.combat': next },
    };
}

async function configureWeapon(
    ship: ShipState,
    host: ShipApplication,
    kind: WeaponKind,
    id?: string,
) {
    const combat = getCombat(ship);
    const component = id
        ? ship.components.find((row) => row.id === id)
        : undefined;
    if (id && (!component || ['hull', 'sails', 'helm'].includes(id)))
        return null;
    const weapon = combat.weapons.find(({ componentId }) => componentId === id);
    const preset = presets[weapon?.kind ?? kind];
    const fields = [
        field('name', 'Weapon name', component?.name ?? preset.name, {
            isRequired: true,
        }),
        select(
            'kind',
            'Weapon type',
            weapon?.kind ?? kind,
            ['Cannon', 'Ballista'].map((value) => ({ value, label: value })),
            true,
        ),
        integer('hp', 'Current HP', component?.hp ?? preset.hp),
        integer('maxHp', 'Maximum HP', component?.maxHp ?? preset.hp),
        integer('ac', 'Armor Class', component?.ac ?? preset.ac),
        integer('dt', 'Damage threshold', component?.dt ?? 0),
        decimal('kg', 'Mounted mass (kg)', component?.kg ?? preset.kg),
        select('station', 'Crew station', weapon?.stationId ?? '', [
            { value: '', label: 'Unassigned' },
            ...ship.stations.map(({ id, name }) => ({
                value: id,
                label: name,
            })),
        ]),
        integer('crew', 'Sailors per weapon', weapon?.crew ?? 2, 1),
        field('position', 'Deck / position', weapon?.position ?? ''),
        field('arc', 'Firing arc', weapon?.arc ?? ''),
        field(
            'attackFormula',
            'Attack formula',
            weapon?.attackFormula ?? '1d20',
            { isRequired: true },
        ),
        integer('attack', 'Attack modifier', weapon?.attack ?? 4, -100, 100),
        field(
            'damageFormula',
            'Base damage formula',
            weapon?.damageFormula ?? preset.damage,
            { isRequired: true },
        ),
        field('damageType', 'Damage type', weapon?.damageType ?? preset.type),
        integer(
            'normal',
            'Normal range (ft)',
            weapon?.normalRange ?? preset.normal,
        ),
        integer('long', 'Long range (ft)', weapon?.longRange ?? preset.long),
    ];
    const data = await ask(
        host,
        component
            ? `Armament · ${component.name}`
            : `Add ${preset.name.toLowerCase()}`,
        fields,
    );
    if (!data) return null;
    const get = (key: string) => quantityAt(data, fields, key);
    if (get('normal') > get('long'))
        throw new Error('Normal range must not exceed long range.');
    if (get('hp') > get('maxHp'))
        throw new Error('Current HP must not exceed maximum HP.');
    const nextComponent = {
        id: id ?? foundry.utils.randomID(),
        name: text(data, 'name', true),
        hp: get('hp'),
        maxHp: get('maxHp'),
        ac: get('ac'),
        dt: get('dt'),
        kg: get('kg'),
    };
    const nextKind = text(data, 'kind') === 'Ballista' ? 'Ballista' : 'Cannon';
    const next: ShipWeapon = {
        componentId: nextComponent.id,
        kind: nextKind,
        stationId: text(data, 'station'),
        ammoId: weapon?.kind === nextKind ? weapon.ammoId : '',
        payload: weapon?.kind === nextKind ? weapon.payload : undefined,
        ammunition: weapon?.kind === nextKind ? weapon.ammunition : undefined,
        crew: get('crew'),
        position: text(data, 'position'),
        arc: text(data, 'arc'),
        attack: get('attack'),
        attackFormula: formula(data, 'attackFormula', '1d20'),
        damageFormula: formula(data, 'damageFormula', presets[nextKind].damage),
        damageType: text(data, 'damageType'),
        normalRange: get('normal'),
        longRange: get('long'),
    };
    const components = component
        ? ship.components.map((row) =>
              row === component ? nextComponent : row,
          )
        : [...ship.components, nextComponent];
    const detail = await confirmLoadChange(
        host,
        ship,
        { ...ship, components },
        `${nextComponent.name} · ${nextKind} · ${next.crew} sailors`,
    );
    if (detail === null) return null;
    const result = change(
        {
            ...combat,
            weapons: [
                ...combat.weapons.filter((row) => row.componentId !== id),
                next,
            ],
        },
        component ? 'Configured weapon' : 'Added weapon',
        detail,
        true,
    );
    return {
        ...result,
        relatedScopes: ['ship'] as const,
        update: { ...result.update, 'system.components': components },
    };
}

export async function changeArmament(
    ship: ShipState,
    host: ShipApplication,
    action: string,
    id?: string,
): Promise<ShipChange | null> {
    const combat = getCombat(ship);
    if (
        action === 'add-cannon' ||
        action === 'add-ballista' ||
        action === 'weapon'
    ) {
        if (!game.user.isGM || (action === 'weapon' && !id)) return null;
        return configureWeapon(
            ship,
            host,
            action === 'add-ballista' ? 'Ballista' : 'Cannon',
            id,
        );
    }
    if (action === 'attack' || action.startsWith('damage-')) {
        const shot = combat.shots?.find((row) => row.id === id);
        if (!shot) return null;
        const isAttack = action === 'attack';
        const option = shot.damageOptions[Number(action.slice(7))];
        const expression = isAttack ? shot.attackFormula : option?.formula;
        if (
            !expression ||
            (isAttack ? shot.attackTotal !== null : shot.damageTotal !== null)
        )
            return null;
        const roll = await new foundry.dice.Roll(expression).evaluate();
        if (typeof roll.total !== 'number' || !Number.isFinite(roll.total))
            throw new Error('The roll has no finite result.');
        const label = isAttack ? 'Attack' : (option?.label ?? 'Damage');
        const result = change(
            {
                ...combat,
                shots: combat.shots?.map((row) =>
                    row === shot
                        ? {
                              ...row,
                              ...(isAttack
                                  ? { attackTotal: roll.total }
                                  : { damageTotal: roll.total }),
                          }
                        : row,
                ),
            },
            `${shot.name} · ${label}`,
            `${shot.ammo} · ${expression} = ${roll.total}`,
        );
        return {
            ...result,
            afterCommit: () =>
                roll.toMessage({
                    flavor: foundry.utils.escapeHTML(
                        `${shot.name} · ${label} · ${shot.ammo}${!isAttack && shot.damageType ? ` · ${shot.damageType}` : ''}`,
                    ),
                }),
        };
    }
    const weapon = combat.weapons.find((row) => row.componentId === id);
    const component = ship.components.find((row) => row.id === id);
    if (!weapon || !component) return null;
    if (action === 'ammo' && game.user.isGM) {
        const types = payloads.filter(
            (value) =>
                value === 'Standard' ||
                (weapon.kind === 'Cannon'
                    ? value === 'Chain Shot' || value === 'Grapeshot'
                    : value === 'Incendiary Bolt' ||
                      value === 'Grappling Bolt'),
        );
        const fields = [
            select(
                'cargoId',
                'Cargo ammunition',
                '',
                [
                    { value: '', label: 'Choose ammunition' },
                    ...ship.cargo
                        .filter((row) => row.category === 'Ammunition')
                        .map((row) => ({ value: row.id, label: row.name })),
                ],
                true,
            ),
            select(
                'payload',
                'Ammunition effect',
                'Standard',
                types.map((value) => ({ value, label: value })),
                true,
            ),
            field('damage', 'Damage formula override (optional)', ''),
            select(
                'operation',
                'Operation',
                'save',
                [
                    { value: 'save', label: 'Add or replace profile' },
                    { value: 'remove', label: 'Remove profile' },
                ],
                true,
            ),
        ];
        const data = await ask(host, `Ammunition · ${component.name}`, fields);
        if (!data) return null;
        const cargoId = text(data, 'cargoId', true);
        const cargo = ship.cargo.find(
            (row) => row.id === cargoId && row.category === 'Ammunition',
        );
        const payload = types.find((value) => value === text(data, 'payload'));
        if (!cargo || !payload) return null;
        const ammunition = weaponProfiles(weapon).filter(
            (entry) => entry.cargoId !== cargoId,
        );
        if (text(data, 'operation') === 'save')
            ammunition.push({
                cargoId,
                payload,
                damageFormula: formula(data, 'damage'),
            });
        const next = { ...weapon, ammoId: '', ammunition };
        return change(
            {
                ...combat,
                weapons: combat.weapons.map((row) =>
                    row === weapon ? next : row,
                ),
            },
            'Updated ammunition profiles',
            `${component.name} · ${cargo.name}`,
            true,
        );
    }
    if (action !== 'fire') return null;
    const next = prepareWeaponFire(ship, weapon);
    const profiles = weaponProfiles(weapon);
    const choices = ship.cargo.filter(
        (row) =>
            row.category === 'Ammunition' &&
            row.quantity >= 1 &&
            profiles.some(({ cargoId }) => cargoId === row.id),
    );
    if (!choices.length)
        throw new Error('This weapon has no configured ammunition in stock.');
    const fields = [
        select(
            'ammunition',
            'Ammunition to spend',
            choices[0]!.id,
            choices.map((row) => ({
                value: row.id,
                label: `${row.name} (${row.quantity})`,
            })),
            true,
        ),
    ];
    const data = await ask(
        host,
        `Fire ${component.name}`,
        fields,
        'Commit one shot. Attack and damage can be rolled separately afterwards.',
    );
    if (!data) return null;
    const ammo = choices.find((row) => row.id === text(data, 'ammunition'));
    const profile = profiles.find(({ cargoId }) => cargoId === ammo?.id);
    if (!ammo || !profile) return null;
    const payload = profile.payload;
    const defaultDamage = weaponDamage({ ...weapon, payload }, '');
    const damage =
        profile.damageFormula ||
        (payload === 'Standard' ? weapon.damageFormula : '') ||
        defaultDamage;
    const shot: WeaponShot = {
        id: foundry.utils.randomID(),
        componentId: component.id,
        stationId: weapon.stationId,
        kind: weapon.kind,
        crew: weapon.crew ?? 2,
        name: component.name,
        ammo: ammo.name,
        attackFormula:
            payload === 'Grapeshot'
                ? ''
                : `(${weapon.attackFormula ?? '1d20'}) + (${weapon.attack})`,
        damageOptions:
            payload === 'Chain Shot' && !profile.damageFormula
                ? [
                      { label: 'Sail damage', formula: '5d10' },
                      { label: 'Hull damage', formula: '1d10' },
                  ]
                : [{ label: 'Damage', formula: damage }],
        damageType:
            payload === 'Chain Shot'
                ? 'Bludgeoning'
                : payload === 'Standard'
                  ? (weapon.damageType ?? presets[weapon.kind].type)
                  : payload === 'Grappling Bolt'
                    ? ''
                    : 'Piercing',
        note:
            payload === 'Grapeshot'
                ? '60 ft cone · DC 15 Dexterity save for half damage'
                : payload === 'Incendiary Bolt'
                  ? 'Incendiary ammunition'
                  : payload === 'Grappling Bolt'
                    ? 'Grappling ammunition'
                    : '',
        attackTotal: null,
        damageTotal: null,
    };
    const cargo = ship.cargo.map((row) =>
        row === ammo ? { ...row, quantity: row.quantity - 1 } : row,
    );
    const result = change(
        { ...next, shots: [...(combat.shots ?? []), shot] },
        `Fired ${component.name}`,
        `1 ${ammo.name} spent · ${shot.crew} sailors`,
    );
    return {
        ...result,
        relatedScopes: ['cargo'],
        update: { ...result.update, 'system.cargo': cargo },
    };
}
