# Paper Character Sheet proof of concept

The module registers a selectable sheet for character actors. It uses Foundry's native ActorSheetV2 and window controls. The sheet uses a paper-inspired layout with light and dark themes and keeps the portrait and vital statistics visible across Character, Spells, Inventory, and Details. Edit mode enables the character name field. The Item Edit action opens the native Item Sheet.

Current HP commits on blur in both Play and Edit mode. Pressing Enter also blurs the field. Type `-12` to subtract 12 from the current HP, `+8` to add 8, or `30` to set it to 30. The sheet clamps HP between zero and the effective maximum.

In Edit mode, ability score inputs save base scores to the actor. The initiative, passive perception, proficiency bonus, AC, and walking speed editors show the system value and its components. A number or deterministic Foundry formula creates a named Active Effect for that stat. Clear the override to restore the automatic value. Proficiency resolves before checks and attacks are prepared, so its formula can refer to base actor data such as `@details.level`.

Sheet Configuration sets the document theme when the sheet opens. The toolbar can also switch themes in the open sheet. Clicking the portrait opens Foundry's image viewer in Play mode and Tokenizer 2 in Edit mode when its API is available. The native file picker is available when Tokenizer 2 is absent. The artwork toggle uses the D&D 5e portrait preference.

The Character view lists equipped weapons and cantrips, using the attack and damage labels prepared by D&D 5e. The Weapons & Cantrips and Class Features searches filter their own sections by name. Spell cards show preparation status beside the spell name. The Inventory tab shows Equip or Unequip for items that support equipment state. These controls update the embedded item and D&D 5e recalculates AC from the new equipment. Owner item cards open the native item sheet, with short plain-text description previews where available.

Switch **Character → Actions → Utilize** to find supported 2024 uses for the character’s equipment, including items inside a carried container. Off-character storage is excluded. Search by action, equipment name, or rule summary. **Use** opens the specific native D&D activity when available. **Details** opens the item sheet with the full rules. Setting a Hunting Trap uses Details. Its save and escape activities apply after setup. For an activity that spends the item's own charges, the list shows the remaining uses and disables Use at zero.

The Sqyre test campaign runs Foundry 14.370 and D&D 5e 6.1.1 with Swipe 2.12.4. With PoC 1.0.2 installed, the Character view measured three columns at 1300 px and one at 337 px, with no horizontal overflow in either case. Both themes, all four views, and the native Strength Check dialog opened on the designated test actor. With a temporary maximum of 58 HP, signed healing, signed damage, and direct values saved on blur. The actor's original 0/0 HP was restored.

PoC 1.0.1 also passed detached Inventory navigation, Temp HP editing with Enter, and a private Strength Check from the detached window. Touch testing with Swipe and resource-consumption tests for weapons, spells, and features are pending.

PoC 1.0.4 was installed in the Sqyre campaign. The designated test actor verified native theme selection, the portrait viewer and artwork toggle, the Tokenizer 2 entry screen, Enter-to-blur, ability score updates, and all five stat overrides. AC and walking-speed formulas recalculated when Dexterity changed. The test values and effects were restored. A populated character sheet was used read-only to verify attack and damage labels, item previews, spell preparation states, and opening the native item sheet.

In PoC 1.0.5, removing and re-equipping a shield changed AC from 15 to 13 and back to 15. Removing a weapon hid it from the Weapons & Cantrips list and re-equipping it restored the row. Both Character searches filtered independently, and the spell list showed the prepared and unprepared badges. The character's equipment and AC were restored and verified.

PoC 1.1 adds direct spell preparation, compendium and original item acquisition, drag-and-drop, and item favorites. Paper opens focused D&D windows for spell slots and spellcasting, inventory and currency, advancement and experience, effects and recovery, biography and proficiencies, and eligible Bastion and Renown features. The character's assigned sheet remains Paper throughout. The [manual test cases](test-cases.md) cover these workflows and their cleanup steps.

## Install and test

Build with `npm run build`. Install the contents of `dist/paper-character-sheet` into `Data/modules/paper-character-sheet` on a Foundry host. Confirm that `module.json` sits at that path's root. Enable the module in a test world. Paper registers as the default for character actors. An existing explicit world default can be changed through **Sheet Configuration**.

| Test | Expected result |
| --- | --- |
| Open the same actor from the directory and a linked or unlinked token | The selected sheet opens for the correct document. Switching back to the system sheet preserves actor and item data. |
| Resize the sheet to 1300 px and below 350 px, then switch themes | Character has three columns at 1300 px and stacks at narrow widths. Current and maximum HP stack at narrow widths and the content has no horizontal overflow. |
| Exercise HP, Temp HP, and a draft name with two clients | Both clients see committed changes. An unrelated update preserves the draft, focus, view and scroll. A signed HP change uses the current HP when the field loses focus. If Temp HP or the name has changed, the sheet shows the current value and asks the user to retry. |
| Test Ability Check, Skill Check, and Saving Throw | Foundry and D&D handle native dialogs, modifiers and roll messages. |
| Test Use and Chat on a weapon, a leveled spell and a limited-use feature | Use follows the native activity and resource dialogs, including activity selection. Chat produces one card and leaves slots, charges, quantity and effects unchanged. |
| Use Pop-out and reattach | Tabs, editing, native item sheets, use and roll dialogs, styling, and document updates work in the correct window. |
| Use an owner, observer, and limited user | Owners can edit and roll. Observers can read statistics. Limited users see identity only. |
| Open via Swipe in the full Foundry client on a touch device | Swipe uses the Foundry character sheet. Check portrait layout and touch resizing using [MOBILE-01](test-cases.md#mobile-01-swipe-routing-portrait-and-touch-resizing). |
| Configure a linked test token to track HP and try AC as the second tracked attribute | Record what the native bars and HUD actually display and who can see each value. Visible on-token AC remains a PoC follow-up if native configuration only exposes it in the HUD. |

The module uses ordinary document updates and the sheet render lifecycle. It relies on native data preparation and Activity handling. Paper renders the current view and keeps section and scroll state for the lifetime of the sheet instance. Future work includes persistent Paper window preferences and large-list profiling.

See the [Foundry sheet registration API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.DocumentSheetConfig.html), [ApplicationV2 window API](https://foundryvtt.com/api/v14/classes/foundry.applications.api.ApplicationV2.html), and [D&D 5e 6.1.1 Item operations](https://github.com/foundryvtt/dnd5e/blob/release-6.1.1/module/documents/item.mjs).
