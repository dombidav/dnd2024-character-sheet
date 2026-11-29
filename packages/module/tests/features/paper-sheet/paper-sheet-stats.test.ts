import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerStatOverride } from '../../../src/features/paper-sheet/paper-sheet-stats.ts';
import { MODULE_ID } from '../../../src/module-id.ts';

describe('Paper stat effects', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('adjusts the native initiative roll and fixed score by the override difference', () => {
        class TestActor {
            type = 'character';
            values = new Map([
                ['system.attributes.init.total', 4],
                ['system.attributes.init.mod', 2],
                ['system.attributes.init.score', 14],
            ]);

            getRollData() {
                return {};
            }
        }

        const config: Record<
            string,
            {
                handler(
                    actor: TestActor,
                    change: { key: string; type: string; value: string },
                ): object;
            }
        > = {};
        vi.stubGlobal('Actor', TestActor);
        vi.stubGlobal('CONFIG', { ActiveEffect: { changeTypes: config } });
        vi.stubGlobal('foundry', {
            dice: {
                Roll: class {
                    static replaceFormulaData(expression: string) {
                        return expression;
                    }
                    get isDeterministic() {
                        return !this.formula.includes('d');
                    }
                    constructor(readonly formula: string) {}
                    evaluateSync() {
                        return { total: Number(this.formula) };
                    }
                },
            },
            utils: {
                getProperty: (actor: TestActor, path: string) =>
                    actor.values.get(path),
                setProperty: (actor: TestActor, path: string, value: number) =>
                    actor.values.set(path, value),
            },
        });

        registerStatOverride();
        const type = `${MODULE_ID.replaceAll('-', '')}.statoverride`;
        const handler = config[type]?.handler;
        if (!handler)
            throw new Error('The override effect type was not registered.');
        const actor = new TestActor();
        const key = 'system.attributes.init.total';
        expect(handler(actor, { key, type, value: '1d20' })).toEqual({});
        expect(handler(actor, { key, type, value: '9' })).toEqual({
            [key]: 9,
            'system.attributes.init.mod': 7,
            'system.attributes.init.score': 19,
        });
        expect(actor.values.get(key)).toBe(9);
    });
});
