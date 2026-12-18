import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ABILITIES,
    SKILLS,
} from '../../../src/features/paper-sheet/paper-sheet-data.ts';
import { registerPaperSheet } from '../../../src/features/paper-sheet/paper-sheet.ts';
import { MODULE_ID } from '../../../src/module-id.ts';

class NativeSheet {
    isEditable = true;
    element = { querySelector: vi.fn() };
    renderChild = vi.fn(async (app: object) => app);
    render = vi.fn();

    constructor(readonly actor: object) {}

    async _preparePartContext(_part: string, context: object) {
        return context;
    }

    _attachPartListeners(part: string, html: object): void;
    _attachPartListeners(): void {
        return;
    }
}

const registerSheet = vi.fn<
    (
        actor: unknown,
        scope: string,
        sheet: typeof NativeSheet & {
            DEFAULT_OPTIONS: {
                actions: {
                    paperView(
                        this: NativeSheet,
                        event: object,
                        target: object,
                    ): Promise<void>;
                    paperActionView(
                        this: NativeSheet,
                        event: object,
                        target: object,
                    ): Promise<void>;
                    paperRoll(
                        this: NativeSheet,
                        event: object,
                        target: object,
                    ): Promise<void>;
                    paperItem(
                        this: NativeSheet,
                        event: object,
                        target: object,
                    ): Promise<void>;
                };
            };
        },
        options: object,
    ) => void
>();

describe('Paper Character Sheet', () => {
    beforeEach(() => {
        vi.stubGlobal('foundry', {
            applications: {
                api: {
                    ApplicationV2: NativeSheet,
                    HandlebarsApplicationMixin: (base: unknown) => base,
                },
                sheets: { ActorSheetV2: NativeSheet },
                apps: { DocumentSheetConfig: { registerSheet } },
            },
        });
        vi.stubGlobal('Actor', class {});
        vi.stubGlobal('Item', class {});
        vi.stubGlobal('CONST', { DOCUMENT_OWNERSHIP_LEVELS: { LIMITED: 1 } });
        vi.stubGlobal('game', { user: {} });
    });

    it('registers Paper as the default only for player characters', () => {
        registerPaperSheet();
        expect(registerSheet).toHaveBeenCalledWith(
            Actor,
            MODULE_ID,
            expect.any(Function),
            {
                label: 'Paper Character Sheet',
                types: ['character'],
                makeDefault: true,
                canBeDefault: true,
            },
        );
    });

    it('renders only identity for limited access without reading actor system data', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const sheet = new Sheet({
            name: 'Test PC',
            img: 'portrait.webp',
            testUserPermission: () => false,
            get system() {
                throw new Error('Restricted data');
            },
        });
        sheet.isEditable = false;
        expect(await sheet._preparePartContext('summary', {})).toEqual({
            name: 'Test PC',
            img: 'portrait.webp',
            canReadStats: false,
            canEdit: false,
            canEditName: false,
        });
        expect(await sheet._preparePartContext('body', {})).toEqual({
            canReadStats: false,
        });
    });

    it('blurs on Enter and commits the signed HP draft against the latest HP', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const hp = { value: 40, effectiveMax: 58 };
        const update = vi.fn(async () => {
            hp.value = 20;
        });
        const sheet = new Sheet({
            system: { attributes: { hp } },
            testUserPermission: () => true,
            update,
        });
        const listeners = new Map<string, (event: object) => void>();
        const input = {
            nodeName: 'INPUT',
            dataset: { paperField: 'hp' },
            defaultValue: '40',
            value: '-12',
            isConnected: true,
            matches: () => true,
            blur() {
                listeners.get('blur')!({ target: this });
            },
        };
        const event = { target: input, key: 'Enter', preventDefault: vi.fn() };
        sheet._attachPartListeners('summary', {
            addEventListener: (
                name: string,
                listener: (event: object) => void,
            ) => listeners.set(name, listener),
        });

        listeners.get('change')!(event);
        expect(update).not.toHaveBeenCalled();
        expect(input.value).toBe('-12');

        hp.value = 32;
        listeners.get('keydown')!(event);
        expect(event.preventDefault).toHaveBeenCalledOnce();
        expect(update).toHaveBeenCalledExactlyOnceWith({
            'system.attributes.hp.value': 20,
        });
        await vi.waitFor(() => expect(input.value).toBe('20'));
    });

    it('keeps item sharing separate from native resource consumption and checks edit permission', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const displayCard = vi.fn();
        const use = vi.fn();
        const item = {
            isOwner: true,
            system: { activities: [{ canUse: true }] },
            displayCard,
            use,
        };
        const sheet = new Sheet({ items: new Map([['test-item', item]]) });
        const { paperItem } = Sheet.DEFAULT_OPTIONS.actions;
        const target = {
            dataset: { operation: 'chat' },
            closest: () => ({ dataset: { itemId: 'test-item' } }),
        };
        const event = {};
        await paperItem.call(sheet, event, target);
        expect(displayCard).toHaveBeenCalledOnce();
        expect(use).not.toHaveBeenCalled();

        target.dataset.operation = 'use';
        await paperItem.call(sheet, event, target);
        expect(use).toHaveBeenCalledExactlyOnceWith(
            { event },
            { options: { sheet } },
        );
        expect(displayCard).toHaveBeenCalledOnce();

        sheet.isEditable = false;
        await paperItem.call(sheet, event, target);
        expect(use).toHaveBeenCalledOnce();
    });

    it('uses the specific carryable Utilize activity and rechecks the item and its charges', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const uses = { max: 10, value: 3 };
        const stabilize = vi.fn();
        const escape = vi.fn();
        const useItem = vi.fn();
        const item = Object.assign(new Item(), {
            id: 'kit',
            name: 'Field medic supplies',
            type: 'consumable',
            isOwner: true,
            identifier: 'healers-kit',
            displayCard: vi.fn(),
            use: useItem,
            system: {
                quantity: 1,
                container: 'backpack',
                uses,
                activities: {
                    contents: [
                        {
                            id: 'escape',
                            name: 'Escape Check',
                            canUse: true,
                            use: escape,
                        },
                        {
                            id: 'stabilize',
                            name: 'Stabilize',
                            canUse: true,
                            use: stabilize,
                            consumption: { targets: [{ type: 'itemUses' }] },
                        },
                    ],
                },
            },
        });
        const trap = Object.assign(new Item(), {
            id: 'trap',
            name: 'Hunting Trap',
            type: 'consumable',
            isOwner: true,
            displayCard: vi.fn(),
            use: useItem,
            system: {
                activities: {
                    contents: [{ id: 'save', name: 'Save', use: escape }],
                },
            },
        });
        const secret = Object.assign(new Item(), {
            ...trap,
            id: 'secret',
            system: { identified: false },
        });
        const items = Object.assign([item, trap, secret], {
            get: (id: string) => (id === item.id ? item : undefined),
        });
        const sheet = new Sheet({
            items,
            appliedEffects: [],
            testUserPermission: () => true,
            system: {
                attributes: { init: { total: 0 }, movement: { speeds: {} } },
                details: {},
                skills: Object.fromEntries(
                    Object.keys(SKILLS).map((key) => [
                        key,
                        { ability: 'dex', total: 0, value: 0 },
                    ]),
                ),
                abilities: Object.fromEntries(
                    Object.keys(ABILITIES).map((key) => [
                        key,
                        { mod: 0, save: { value: 0 } },
                    ]),
                ),
            },
        });
        const { paperActionView, paperItem } = Sheet.DEFAULT_OPTIONS.actions;
        expect(await sheet._preparePartContext('body', {})).toMatchObject({
            utilizeCount: 2,
            utilizeRows: [],
        });
        await paperActionView.call(
            sheet,
            {},
            { dataset: { actionView: 'utilize' } },
        );
        expect(await sheet._preparePartContext('body', {})).toMatchObject({
            utilizeRows: [
                {
                    id: 'trap',
                    canUse: false,
                    activityId: undefined,
                    canOpenDetails: true,
                },
                {
                    id: 'kit',
                    canUse: true,
                    activityId: 'stabilize',
                    remainingUses: 3,
                },
            ],
        });

        const target = {
            dataset: { operation: 'utilize', activityId: 'escape' },
            closest: () => ({ dataset: { itemId: 'kit' } }),
        };
        const event = {};
        await paperItem.call(sheet, event, target);
        target.dataset.activityId = 'stabilize';
        await paperItem.call(sheet, event, target);
        uses.value = 0;
        await paperItem.call(sheet, event, target);
        expect(await sheet._preparePartContext('body', {})).toMatchObject({
            utilizeRows: [
                { id: 'trap' },
                { id: 'kit', canUse: false, remainingUses: 0 },
            ],
        });
        expect(stabilize).toHaveBeenCalledExactlyOnceWith(
            { event },
            { options: { sheet } },
        );
        expect(escape).not.toHaveBeenCalled();
        expect(useItem).not.toHaveBeenCalled();
    });

    it('updates the embedded equipment state and ignores stale or unsupported toggles', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        // The mocked field keeps the native D&D property name.
        const system: { [key: string]: unknown } = { equipped: false };
        const updateEmbeddedDocuments = vi.fn(
            async (_type: string, [patch]: Record<string, unknown>[]) => {
                system.equipped = patch?.['system.equipped'];
            },
        );
        const item = Object.assign(new Item(), {
            id: 'shield',
            getFlag: vi.fn(),
            type: 'equipment',
            isOwner: true,
            system,
            displayCard: vi.fn(),
            use: vi.fn(),
        });
        const sheet = new Sheet({
            items: new Map([['shield', item]]),
            testUserPermission: () => true,
            isOwner: true,
            updateEmbeddedDocuments,
        });
        const { paperView, paperItem } = Sheet.DEFAULT_OPTIONS.actions;
        await paperView.call(sheet, {}, { dataset: { view: 'inventory' } });
        const target = {
            dataset: { operation: 'equip', equipped: 'true' },
            closest: () => ({ dataset: { itemId: 'shield' } }),
        };
        await paperItem.call(sheet, {}, target);
        await paperItem.call(sheet, {}, target);
        expect(updateEmbeddedDocuments).toHaveBeenCalledExactlyOnceWith(
            'Item',
            [
                {
                    _id: 'shield',
                    'system.container': null,
                    'system.equipped': true,
                },
            ],
        );
        target.dataset.equipped = 'false';
        await paperItem.call(sheet, {}, target);
        expect(updateEmbeddedDocuments).toHaveBeenNthCalledWith(2, 'Item', [
            {
                _id: 'shield',
                'system.container': null,
                'system.equipped': false,
            },
        ]);
        Object.assign(item, { type: 'feat' });
        await paperItem.call(sheet, {}, target);
        expect(updateEmbeddedDocuments).toHaveBeenCalledTimes(2);
    });

    it('lets the native roll dialog open as a child of this sheet', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const dialog = {};
        const options = { force: true };
        const rollAbilityCheck = vi.fn<
            (
                config: object,
                dialog: {
                    sheet: {
                        _renderChild(
                            app: object,
                            options?: object,
                        ): Promise<unknown>;
                    };
                },
            ) => Promise<void>
        >(async (_config, { sheet }) => {
            await sheet._renderChild(dialog);
            await sheet._renderChild(dialog, options);
        });
        const sheet = new Sheet({ rollAbilityCheck });
        const event = {};
        await Sheet.DEFAULT_OPTIONS.actions.paperRoll.call(sheet, event, {
            dataset: { roll: 'check', key: 'str' },
        });
        expect(rollAbilityCheck).toHaveBeenCalledExactlyOnceWith(
            { ability: 'str', event },
            { sheet },
        );
        expect(sheet.renderChild).toHaveBeenNthCalledWith(1, dialog, undefined);
        expect(sheet.renderChild).toHaveBeenNthCalledWith(2, dialog, options);
        expect(sheet.renderChild).toHaveBeenCalledTimes(2);
    });

    it('passes concentration saving throws to the native actor', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const rollConcentration = vi.fn();
        const sheet = new Sheet({ rollConcentration });
        const event = {};
        await Sheet.DEFAULT_OPTIONS.actions.paperRoll.call(sheet, event, {
            dataset: { roll: 'concentration' },
        });
        expect(rollConcentration).toHaveBeenCalledExactlyOnceWith(
            { event },
            { sheet },
        );
    });
});
