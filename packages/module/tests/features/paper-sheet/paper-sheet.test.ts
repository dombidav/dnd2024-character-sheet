import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerPaperSheet } from '../../../src/features/paper-sheet/paper-sheet.ts';
import { MODULE_ID } from '../../../src/module-id.ts';

class NativeSheet {
    isEditable = true;
    renderChild = vi.fn(async (app: object) => app);

    constructor(readonly actor: object) {}

    async _preparePartContext(_part: string, context: object) {
        return context;
    }
}

const registerSheet = vi.fn<
    (
        actor: unknown,
        scope: string,
        sheet: typeof NativeSheet & {
            DEFAULT_OPTIONS: {
                actions: {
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

    it('lets the native roll dialog open as a child of this sheet', async () => {
        registerPaperSheet();
        const Sheet = registerSheet.mock.calls[0]![2];
        const dialog = {};
        const rollAbilityCheck = vi.fn<
            (
                config: object,
                dialog: {
                    sheet: { _renderChild(app: object): Promise<unknown> };
                },
            ) => Promise<void>
        >(async (_config, { sheet }) => {
            await sheet._renderChild(dialog);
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
        expect(sheet.renderChild).toHaveBeenCalledExactlyOnceWith(dialog);
    });
});
