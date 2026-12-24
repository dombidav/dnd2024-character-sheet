import { afterEach, expect, it, vi } from 'vitest';
import { registerItemTheme } from '../../../src/features/sheet-theme/item-theme.ts';

afterEach(() => vi.unstubAllGlobals());

it.each(['', 'light', 'dark'])(
    'defaults the item theme only when unset (%s)',
    (theme) => {
        const classes = new Set(['theme-light']);
        class ItemSheetV2 {
            item = {};
            element = {
                classList: {
                    contains: (name: string) => classes.has(name),
                    remove: (name: string) => classes.delete(name),
                    add: (name: string) => classes.add(name),
                },
            };
        }
        const on = vi.fn();
        vi.stubGlobal('Hooks', { on });
        vi.stubGlobal('foundry', {
            applications: {
                sheets: { ItemSheetV2 },
                apps: {
                    DocumentSheetConfig: {
                        getSheetThemeForDocument: () => theme,
                    },
                },
            },
        });
        registerItemTheme();
        expect(on).toHaveBeenCalledWith(
            'renderItemSheetV2',
            expect.any(Function),
        );
        on.mock.calls[0]?.[1](new ItemSheetV2());
        expect([...classes]).toEqual([theme ? 'theme-light' : 'theme-dark']);
    },
);
