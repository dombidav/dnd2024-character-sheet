import { type ApplicationRenderContext } from '@client/applications/_types.mjs';
import { type DocumentSheetRenderOptions } from '@client/applications/api/document-sheet.mjs';
import { type default as FormDataExtended } from '@client/applications/ux/form-data-extended.mjs';
import { MODULE_ID } from '../../module-id.ts';
import { getShipState, SHIP_SUBTYPE } from '../ship-manifest/ship-model.ts';
import { validateLoad } from '../ship-manifest/ship-state.ts';
import { getWeaponItemData, SHIP_WEAPON_TYPE } from './weapon-item.ts';

export function registerShipWeaponSheet(): void {
    const { HandlebarsApplicationMixin } = foundry.applications.api;
    const { ItemSheetV2 } = foundry.applications.sheets;
    class ShipWeaponSheet extends HandlebarsApplicationMixin(
        ItemSheetV2<foundry.documents.Item>,
    ) {
        static override DEFAULT_OPTIONS = {
            classes: ['ship-manifest', 'ship-weapon-sheet'],
            tag: 'form',
            position: { width: 480, height: 640 },
            window: { resizable: true },
            form: { closeOnSubmit: false, submitOnChange: false },
        };
        static override PARTS = {
            body: {
                template: `modules/${MODULE_ID}/templates/weapon-item.hbs`,
            },
        };

        protected override async _onRender(
            context: ApplicationRenderContext,
            options: DocumentSheetRenderOptions,
        ) {
            await super._onRender(context, options);
            this.element.classList.toggle(
                'ship-manifest-dark',
                foundry.applications.apps.DocumentSheetConfig.getSheetThemeForDocument(
                    this.item,
                ) !== 'light',
            );
        }

        get #canEditWeapon(): boolean {
            if (!this.isEditable || !game.user.isGM) return false;
            if (!this.item.isOwned) return true;
            const sheet = this.actor?.sheet;
            return (
                !!sheet &&
                'isArmamentEditing' in sheet &&
                sheet.isArmamentEditing === true
            );
        }

        protected override async _prepareContext(
            options: DocumentSheetRenderOptions,
        ) {
            const context = await super._prepareContext(options);
            const weapon = getWeaponItemData(this.item);
            return {
                ...context,
                weapon,
                name: this.item.name,
                image: this.item.img,
                isCannon: weapon.kind === 'Cannon',
                isEditableWeapon: this.#canEditWeapon,
            };
        }

        protected override _prepareSubmitData(
            event: SubmitEvent,
            form: HTMLFormElement,
            formData: FormDataExtended,
            updateData?: object,
        ): object {
            if (!this.#canEditWeapon)
                throw new Error(
                    'Enable Edit mode on the Ship Manifest before editing an owned weapon.',
                );
            const data = super._prepareSubmitData(
                event,
                form,
                formData,
                updateData,
            );
            const actor = this.actor;
            const weight: unknown = foundry.utils.getProperty(
                data,
                'system.kg',
            );
            if (actor?.type === SHIP_SUBTYPE && typeof weight === 'number') {
                const ship = getShipState(actor);
                const id = this.item.id;
                validateLoad(ship, {
                    ...ship,
                    components: ship.components.map((row) =>
                        row.itemId === id ? { ...row, kg: weight } : row,
                    ),
                    weaponItems: ship.weaponItems?.map((row) =>
                        row.id === id
                            ? {
                                  ...row,
                                  definition: { ...row.definition, kg: weight },
                              }
                            : row,
                    ),
                });
            }
            return data;
        }
    }
    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        Item,
        MODULE_ID,
        ShipWeaponSheet,
        { types: [SHIP_WEAPON_TYPE], makeDefault: true, label: 'Ship Weapon' },
    );
}
