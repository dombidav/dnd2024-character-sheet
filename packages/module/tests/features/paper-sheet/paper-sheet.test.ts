import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerPaperSheet } from '../../../src/features/paper-sheet/paper-sheet.ts';
import { MODULE_ID } from '../../../src/module-id.ts';

class NativeSheet {
    isEditable = true;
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

    it('registers only for character actors without replacing the default', () => {
        registerPaperSheet();
        expect(registerSheet).toHaveBeenCalledWith(
            Actor,
            MODULE_ID,
            expect.any(Function),
            {
                label: 'Paper Character Sheet',
                types: ['character'],
                makeDefault: false,
                canBeDefault: false,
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
