import { expectTypeOf, it } from 'vitest';
import { settings } from '../src/settings.ts';
import { type SettingsValuesOf } from '@template/foundry-core';

/** Compile the module's setting value contracts without reading Foundry settings at runtime. */
function verifySettingTypes(): void {
    expectTypeOf(settings.get('theme')).toEqualTypeOf<'paper' | 'dark'>();
    expectTypeOf(settings.get('isVerbose')).toEqualTypeOf<boolean>();
    expectTypeOf<SettingsValuesOf<typeof settings>['theme']>().toEqualTypeOf<
        'paper' | 'dark'
    >();
    settings.set('theme', 'dark');
    // @ts-expect-error Only declared choices can be assigned.
    settings.set('theme', 'unknown');
}

it('infers the theme choice union without literal assertions or explicit generic arguments', () => {
    expectTypeOf(verifySettingTypes).returns.toEqualTypeOf<void>();
});
