# Paper Character Sheet proof of concept

The first build registers a selectable sheet for character actors. It uses Foundry's native ActorSheetV2 and window controls. The compact summary stays visible while switching between Character, Spells, Inventory, and Details. Edit mode enables the character name field. HP and Temp HP accept edits in either mode and save on leaving the field or pressing Enter. The Item Edit action opens the native Item Sheet.

The test campaign was upgraded to Foundry 14.370 and D&D 5e 6.1.1. Swipe 2.12.4 is installed. The Character view measured three columns at 1300 px and one at 350 px, with no horizontal overflow in either case. Inventory navigation worked in a detached window. With PoC 1.0.1 active, Temp HP was saved with Enter and restored. The Strength Check prompt opened inside the detached window and produced a private roll card. Touch testing with Swipe and tests involving populated weapon, spell, and feature lists are still pending.

## Install and test

Build with `npm run build`. Install the contents of `dist/module` into `Data/modules/paper-character-sheet` on a Foundry host. Confirm that `module.json` sits at that path's root. Enable the module in a test world, then select **Paper Character Sheet** on the designated test actor. The registration leaves Foundry's default sheet selection in place.

| Test | Expected result |
| --- | --- |
| Open the same actor from the directory and a linked or unlinked token | The selected sheet opens for the correct document. Switching back to the system sheet preserves actor and item data. |
| Resize the sheet to 1300 px and 350 px | Character has three columns at 1300 px and stacks at 350 px. Controls remain readable and the content has no horizontal overflow. |
| Exercise HP, Temp HP, and a draft name with two clients | Both clients see committed changes. An unrelated update preserves the draft, focus, view and scroll. If the field's starting value has changed, the sheet shows the current value and asks the user to retry. |
| Test Ability Check, Skill Check, and Saving Throw | Foundry and D&D handle native dialogs, modifiers and roll messages. |
| Test Use and Chat on a weapon, a leveled spell and a limited-use feature | Use follows the native activity and resource dialogs, including activity selection. Chat produces one card and leaves slots, charges, quantity and effects unchanged. |
| Use Pop-out and reattach | Tabs, editing, native item sheets, use and roll dialogs, styling, and document updates work in the correct window. |
| Use an owner, observer, and limited user | Owners can edit and roll. Observers can read statistics. Limited users see identity only. |
| Open via Swipe on a touch device with its own sheet disabled | The test character's selected sheet opens and touch gestures continue to work. Record the exact Swipe settings and browser version. |
| Configure a linked test token to track HP and try AC as the second tracked attribute | Record what the native bars and HUD actually display and who can see each value. Visible on-token AC remains a PoC follow-up if native configuration only exposes it in the HUD. |

The module uses ordinary document updates and the sheet render lifecycle. It relies on native data preparation and Activity handling. The first build renders the current view only and keeps section and scroll state for the lifetime of the sheet instance. Remaining work includes persistent window preferences, the full editing and item management flows, large-list profiling, and the live checks above.

See the [Foundry sheet registration API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.DocumentSheetConfig.html), [ApplicationV2 window API](https://foundryvtt.com/api/v14/classes/foundry.applications.api.ApplicationV2.html), and [D&D 5e 6.1.1 Item operations](https://github.com/foundryvtt/dnd5e/blob/release-6.1.1/module/documents/item.mjs).
