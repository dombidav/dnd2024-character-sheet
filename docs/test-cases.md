# Paper Character Sheet manual test cases

This suite covers the installed Paper Character Sheet from opening a character through play, editing, and inventory management. Start each workflow from Paper. Use native dialogs opened by Paper for the relevant steps and use the D&D sheet as a comparison only in **SHEET-01**.

## Test setup

1. Record the module version or commit, Foundry and D&D versions, browser, input device, enabled integrations and test world. Foundry 14.370 and D&D 5e 6.1.1 are the baseline. Use two authenticated browser sessions for the concurrency and permission cases.
2. Use a test world or disposable fixtures. Prepare a GM, an Owner without GM privileges, an Observer, a Limited user and a user with no access. Give the GM a linked token and an unlinked token for the same character, plus a small combat encounter. Use a second owned character for transfers and a blank character for first-time setup and advancement.
3. Give the main fixture a class and subclass, species, background, changing ability modifiers, a distinct character portrait and token image, and current/max HP of 40/58 with 0 Temp HP. Add a prepared caster with normal slots, a Pact caster for Pact slots, and a multiclass fixture with two casting abilities. Include a prepared spell, an unprepared spell, an always-prepared spell, a spell with no preparation requirement, a cantrip and an activity-granted spell.
4. Include an equipped attack weapon, an unequipped one, a shield, armor, stackable consumables, a charged feature, an unidentified attunable item and nested containers. Use a long formatted item description with a `.secret` block and a different unidentified description. Prepare expendable items for each loadout category in **STORE-02**. Record baseline values and take fixture copies before testing advancement, recovery, transfers or deletion.
5. Run **SHEET-01** first. Run the core character, spell, inventory and record cases as Owner, then run the integration, permission and window cases with the listed roles and devices. Test touch gestures on a phone. Desktop viewport emulation covers layout and mouse interaction.
6. Restore fixtures, settings, equipment, consumable quantities, effects and resources after each case. Reopen the sheet after persistent changes and reload Foundry when the case calls for it. Record Pass, Fail or Blocked for each case with build, role, observed values and any unverified steps. Use the [execution record](#execution-record) as historical evidence.

## Sheet entry, layout and identity

### SHEET-01 Registration and actor entry points

1. Enable the module in a D&D world with no saved character sheet override. Open the main fixture from **Actors**, then from its linked token. Open the unlinked token sheet and verify the source character's values before making a small edit unique to that token.
2. As GM, open **Sheet Configuration**. Verify Paper is available as the character default and set it explicitly in the test world. On one disposable actor set **This Sheet** to the native D&D character sheet. Inspect its name, HP and a known item, then set **This Sheet** back to Paper and reopen.
3. Open an NPC and a group actor through the directory. Inspect the console on world load for Paper errors. If checking a deployment, compare the loaded script URL with the script referenced by the installed version's manifest.

**Expected.** Paper opens by default for characters without an explicit override. The linked token shares the world actor, while edits through an unlinked token affect its own actor data. The sheet override round trip preserves data. NPC and group sheets keep their native types. Restore the previous default and test token data.

### SHEET-02 Navigation, responsive layout and empty states

1. In both themes visit **Character**, **Spells**, **Inventory** and **Details** at desktop width (about 1300 px). Check the active tab, shared header and that the name is followed by level before class/subclass. Check that species and background are separated by a single pipe. Repeat with a long name and a fixture missing species, background and subclass.
2. Reduce the sheet width to about 337 px. Visit all four tabs in each theme. Check all six abilities, HP including slashes and both numbers, the center of the Initiative value and the bounds of Heroic Inspiration. Scroll to the bottom of every tab and open an item or configuration dialog.
3. Collapse **Recovery & conditions** and **Class features**. Scroll the Character and Inventory views to distinct positions. Switch away and back, then trigger a harmless actor update from the other session. Check the collapsed sections, active tab and scroll within the open sheet.
4. Visit the four tabs on the blank fixture. Inspect empty features, spells, slots, equipment and biography, then add a single disposable item.

**Expected.** The wide Character view uses three columns and the narrow view stacks. All controls stay reachable and content reflows without horizontal clipping. Empty data shows appropriate empty messages. A sheet rerender preserves view state, and the new item replaces the empty equipment list on the relevant view.

### SHEET-03 Theme settings and Play/Edit modes

1. With the actor and world using their default theme selection, set the module client theme to **Parchment** in **Configure Settings**. Open the sheet, switch to **Dark** from the toolbar, close and reopen, then reload on that client. Open on the second client with its own theme setting.
2. Set **This Sheet > Theme** to **Light** in Sheet Configuration and save. Repeat with **Dark**. Switch using the toolbar with a document theme set. Change to **Light** again in Sheet Configuration and verify the newly saved selection takes effect. Clear the explicit theme and restore client preferences.
3. In **Play mode** check that HP and play actions are available and the name displays as text. Switch to **Edit mode**, change the name with Enter, reopen and verify it persisted. Toggle back to Play and verify base ability scores and the five calculated statistics are now displayed without their editing controls.

**Expected.** Client theme preferences persist for that client. Explicit document or world theme settings apply on open. The toolbar also works on the open sheet with a configured theme. Name editing is available in Edit mode. Restore the test name and theme configuration.

### SHEET-04 Portrait, token artwork and Tokenizer 2

1. In Play mode click the character portrait. Close the native Foundry image viewer, use **Show token image** and open the viewer again. Repeat with a video token fixture, if available.
2. Switch between token artwork and portrait after reopening the sheet. Test on a linked actor and on the unlinked token. Inspect the displayed artwork so the unlinked token can be distinguished from the prototype token.
3. Enable Tokenizer 2 in the test world. In Edit mode open the artwork control on the world actor and on the unlinked token. Cancel the first edit and apply a reversible change to the second. With Tokenizer 2 inactive, repeat using the native file picker for a portrait and token texture.

**Expected.** Play opens Foundry's viewer for the selected artwork. The artwork preference survives reopening. Edit opens Tokenizer 2 when available, with the appropriate actor or token, and uses the Foundry picker otherwise. Cancelling leaves the images intact. Restore both the artwork and the integration settings.

## Vitals, abilities and rolls

### HP-01 Absolute HP, damage, healing and Temp HP

1. With 40/58 HP and 0 Temp HP, type `-7` in **Current HP**. Keep the field focused and check from the second session that HP is still 40. Leave the field with Tab and verify 33.
2. Type `+5` and press Enter. Verify that focus leaves the input and HP is 38 on both sessions. Set `12` by clicking elsewhere, then set `0` with Enter. Verify that the progress indicator follows each value.
3. From zero, type `+999` and verify 58, then type `−999` with a Unicode minus and verify zero. Set HP to 20 and click the plus and minus buttons once each, waiting for each update. Try a blank value, `abc` and `2.5`.
4. Set Temp HP to 6 with Enter, change Current HP by `-2` and verify Temp HP is still 6. Try an invalid Temp HP value and then set it to 0 with blur. Repeat a signed HP update in Edit mode and check the values after reopening.

**Expected.** HP is saved on blur and Enter triggers one blur commit. Unsigned integers and zero set HP, signed values change the current HP, and boundary values clamp to 0–58. Each button changes HP by one. Invalid input restores the saved value and shows feedback. Direct Current HP editing and Temp HP editing change their own fields. Restore the initial values.

### HP-02 Drafts and concurrent updates

1. Start at 40 HP. In session A type `-8` and keep focus in the field. In session B set HP to 45. Verify the draft and caret remain in session A and no damage has been applied yet. Press Enter in A and verify 37 in both sessions.
2. In session A draft a new Temp HP while B commits a different Temp HP. Commit A's draft and record the conflict notification and the stored value. Repeat with two different names in Edit mode.
3. In either session start another edit and have the other session change an unrelated actor field. Verify the draft survives and commits normally. With a sheet other than Character selected, check that the update leaves that tab active.

**Expected.** Relative HP updates use the value at commit time, never the older draft baseline. Conflicting name and Temp HP edits keep the committed value from the other session and show a retry warning. Unrelated renders preserve drafts, focus and active tab. Restore the original values.

### STAT-01 Ability scores and prepared values

1. Record six base scores, modifiers, one proficient skill and one proficient save. In Edit mode change Dexterity from 12 to 16 with Enter. Inspect Dexterity's modifier, a Dexterity-based skill and save, and native Initiative. Exercise blur on a second ability.
2. Give the fixture an effect that changes one effective ability score and compare the Edit field's base value, its effective score tooltip and the Play display. Commit an empty, negative or fractional score and verify feedback.
3. Reopen in Play mode and verify the valid base changes persisted. Cancel or remove the test effect and restore the scores.

**Expected.** Saving a base score updates prepared values and preserves their proficiency rules. With no other modifiers, changing Dexterity from 12 to 16 increases its modifier by two. Invalid values do not persist.

### STAT-02 Automatic values and overrides

1. In Edit mode open each statistic editor for Armor Class, Initiative, Walking Speed, Passive Perception and Proficiency Bonus. Record **Current**, **Automatic** and the listed components. Compare with the fixture's equipment, abilities, movement and level.
2. For each statistic save a distinguishable fixed number, check the header or Character value and reopen the editor. Verify that Automatic still shows the system result. Check that the initiative roll dialog and a proficient check use the changed modifier where applicable.
3. Save a deterministic formula for each statistic. Use `10 + @abilities.dex.mod` for Armor Class and Passive Perception, `1 + @abilities.dex.mod` for Initiative, `25 + @abilities.dex.mod` for Walking Speed and `2 + @details.level` for Proficiency Bonus. Change Dexterity and verify the dependent formulas recalculate. Check the proficiency formula against the current level and, if running **LEVEL-02**, repeat after leveling.
4. Try `1d4` and `@notARealValue`, then cancel a separate unsaved change. Clear the override field and save to restore the automatic value. Verify persistence after a reload and look for duplicate **Paper Sheet** stat effects.

**Expected.** Each editor shows the system calculation and the current value. One override per statistic persists across reopening and recalculates from exposed data. Invalid formulas and cancellation preserve the prior valid value. Clearing the override removes its effect and restores the system result.

### COMBAT-01 HP, Hit Dice and death-save configuration

1. Open **Configure HP**. Temporarily change maximum HP, then inspect the effective maximum, progress indicator and HP clamping in the sheet header. Cancel a second change.
2. Open **Configure Hit Dice** and adjust a spent die. Open **Configure death saves** and set one success and one failure. Open **Configure concentration**, inspect the native options and cancel.
3. Reopen the sheet and compare the stored counters against the native editors, then restore their original values.

**Expected.** Paper refreshes the effective maximum, dice counts and death-save counters from native data as soon as the changes are applied. Cancelling leaves the last saved configuration intact.

### COMBAT-02 Native checks, saves and initiative

1. In Play mode open a Strength check, a proficient skill check and a proficient saving throw from the Character view. Test normal and advantage or disadvantage in the native dialog. Set one to a private roll and cancel another before resolving.
2. With the linked test token in the disposable encounter, click Initiative and complete the native dialog. Check the chat roll's modifier and the combat tracker entry. Compare the selected actor in all roll dialogs to the fixture being tested.
3. From another role, confirm the private roll's visibility matches Foundry's selected roll mode. Verify Observer cannot initiate a roll from the Paper sheet.

**Expected.** The dialogs use the prepared D&D modifiers and native visibility options. Each confirmation produces a single roll or appropriate combat update. Cancelling creates neither. Restore the encounter fixture.

### COMBAT-03 Heroic Inspiration, rests and death saving throws

1. Toggle **Heroic Inspiration** from its original state and back. Verify the text and button state on both clients. Reopen between changes to confirm persistence.
2. Record HP, Hit Dice, slots, item/feature charges and rest-sensitive effects. Open **Short Rest**, cancel it, then repeat and spend a Hit Die. On a copied fixture, open **Long Rest** and confirm using the test world's rest settings.
3. On a zero-HP disposable character, click **Death Save** and resolve the native dialog. Record the roll and resulting success, failure, HP or effect changes according to that roll. Verify the Paper counters and repeat after opening **Configure death saves**.

**Expected.** Inspiration state persists. Recovery changes match native D&D and the world's rest rules. A cancelled rest leaves resources intact. The death-save summary reflects the system's outcome. Compare token bars and HUD where configured, then restore the resource snapshots.

## Spellbook

### SPELL-01 Prepare and unprepare

1. Open Spells and record the preparation count and limit for the prepared caster.
2. Prepare the unprepared spell from its list row. Unprepare the previously prepared spell. Reload the sheet.
3. Inspect badges for prepared and unprepared spells, cantrips, always-prepared spells and spells that require no preparation. Inspect a linked activity grant and a spell using a recharge mechanic, then try the same flow as Observer.

**Expected.** Both changes persist and affect the appropriate preparation count. The other casting source's count is unchanged. Always-prepared, cantrip and granted entries follow the D&D rules for their casting source. Observer can read the statuses. Restore the original preparations as Owner.

### SPELL-02 Configure slots and casting

1. Change the remaining slots with the pips in Manage Spellbook. Open Configure spell slots to change the maximum. Repeat with a Pact pool.
2. Use a multiclass caster with two different casting abilities. In **Manage spellbook**, mark another class as the primary spellcasting ability. Record the new attack modifier and save DC. Inspect the available choice on a single-class caster as well.
3. Reopen the Spellbook after restoring the native slot maximum. Compare against a character with zero slots and verify that the empty state is usable.

**Expected.** Each pool displays the stored counts. Attack and save DC come from the D&D system after the ability change. The class-managed caster follows the restrictions of the native editor. Restore the original pools and ability.

### SPELL-03 Search, roll and consume resources

1. In **Spell list**, compare cantrips and spells from multiple levels. Search using a mixed-case name fragment, test a term with no match, then clear the field. Switch away and back with a search active.
2. From Paper use a cantrip, then use a spell with native attack or save and damage options. Cancel a leveled cast, then cast it once with one normal slot consumed. Repeat with a Pact slot if offered by the spell and caster. Check attack/DC, damage or effect, chat and remaining slots.
3. If the fixture permits it, upcast the spell through the native dialog and test trying to cast with depleted resources. Use **Chat** without casting the spell and compare slots, charges and concentration before and after.

**Expected.** The list is ordered by spell level and filtering is case-insensitive. Clearing restores rows and the query survives changing tabs in the same window. Cast results and resource changes follow native D&D, including upcasting and depleted resources. Cancelling and Chat leave resources unchanged. Restore slots, effects and preparation.

## Inventory and owned documents

### ITEM-01 Add from the browser and create

1. Use the Add controls from Inventory and Spells to open the compendium browser. Add one ordinary item and one leveled spell to the test actor.
2. Create an original test item and a test spell from their respective views. Open each native item sheet and confirm the owner and type.

**Expected.** The actor receives one embedded document per addition and each appears in the relevant view. The just-created documents can be updated from the Paper Sheet. A cancelled creation adds nothing. Remove the four test entries during fixture reset.

### ITEM-02 Drag, move and transfer items

1. Drag a compendium item to Inventory and a compendium spell to Spells. Drag a spell onto Inventory and inspect the result.
2. Move an owned test item into a bag, move it to a nested bag, then move it back out. Attempt to move the outer bag inside its descendant.
3. Copy a test item to the second actor. Then transfer a separate test item using the D&D move behavior. Check both inventories.

**Expected.** Valid drops use normal D&D import, scroll, and container behavior. The nested cycle is rejected. A copy preserves the original and a move leaves one copy total. Both actors show coherent quantities and capacity. Restore the disposable inventories.

### ITEM-03 Edit counts, split, duplicate and delete

1. Set a stack to four and split off one item. Manually change a limited-use item's remaining charges and reopen the sheet.
2. Duplicate a test item. Start deletion and cancel. Start deletion again and confirm.

**Expected.** The split results are three and one. Remaining charges persist. Duplicate creates a distinct embedded item. The cancelled deletion preserves the copy and confirmed deletion removes it. Restore the original stack and charges.

### ITEM-04 Attunement, identification and money

1. Identify a test magic item with the GM. Attune and unattune it as Owner, recording the actor's attunement total and any item-granted effect.
2. Change a denomination in **Item tools** with the native window in Edit mode. Open **Manage coins** and exercise the conversion controls. Reopen Inventory.

**Expected.** The item follows the native permissions, attunement limit and effect behavior. The stored denominations match the currency dialog. Restore item flags and coins.

### ITEM-05 Descriptions, native item sheets and activity labels

1. In **Weapons & cantrips**, compare an equipped weapon and a cantrip against their native item sheets. Use a weapon with two visible activities, a hidden activity and a multi-part damage formula. Check each attack bonus, dice and modifiers. Compare a save-only cantrip to confirm it has no attack bonus label when the activity supplies none.
2. On Character cards for a class feature, species trait and feat, and on Spells and Inventory cards, inspect the preview of a long description. Check HTML, links, an empty description and secret sections. Compare a GM and a non-GM on the unidentified item.
3. Click the card body, then Tab to **Edit [item name]** and press Enter. Edit a disposable description, close the native item sheet and inspect the refreshed preview. Click **Chat** and confirm the item editor did not open from the button.

**Expected.** Visible activity labels match the D&D calculation. The descriptions are shortened plain text with readable labels, and hidden sections and unidentified details stay private. Each card opens the correct native embedded item and its buttons run independently. Restore the edited description.

### ITEM-06 Use actions, selection and chat

1. Use an equipped weapon with more than one usable activity. Cancel the chooser, then reopen, select a specific activity and resolve its native roll. Compare the resulting card, attack and damage to **ITEM-05**.
2. Use a charged class feature and a stackable consumable once each. Verify remaining charges and quantity against D&D's consumption settings. Open the **Use** dialog on a charged feature and try activating that same row again while the first dialog is open.
3. Use **Chat** on the weapon, spell and charged feature. For each click count the messages and compare HP, slots, quantities, charges and effects before and after.

**Expected.** Use selects and resolves the intended activity through D&D, with one active use per item and no unintended duplicate consumption. Chat shares one card per click and leaves resources and effects as they were. Restore the test items and resources.

### STORE-01 View and manage containers

1. Give a test character a backpack with a nested pouch and an item in each. Open **Inventory > Manage inventory** as Owner and Observer at desktop and narrow window widths.
2. Switch between **All items** and **Manage inventory**. Search by an item name fragment and search for the item inside the pouch. Verify the small location tag in All items. Select a container and compare capacity and units against the native container data. Check a weight-based, a count-based and a no-limit container if available.
3. Add a Backpack and a Pouch. Rename one twice and verify that the muted original name survives both renames and reopening. Cancel removal of an empty container, then confirm. Attempt removal while a container has items and verify that its contents stay in place.
4. Move a stack between bags with **Move to**, including a partial stack on a touch device. Cancel a separate move. Drag another item between two visible locations. Attempt to move a bag into its own descendant, nest beyond five levels and exceed a configured capacity. Check the source and destination inventory after each operation.

**Expected.** The Paper views show every item once and container capacities follow D&D. Names persist and the previous name remains visible. Invalid moves preserve the original quantities, parent links and equipment state. Observer can inspect on-character contents with no mutation controls.

### STORE-02 Equip from storage and enforce loadout limits

1. Move a shield from a backpack into **Carried gear**, then move it out. Record AC and Equipped status each time. Repeat with **Equip** and **Unequip** in All items. Equip a weapon and then unequip it. Confirm the row appears and disappears in **Weapons & cantrips** while the cantrips remain visible.
2. For each row in the table, fill the allowance and attempt one more item of that category. Use a stack to test quantities instead of counting item rows. Restore the baseline between categories. Also combine a large weapon and two compatible one-handed items to check that the categories can coexist.
3. With empty quick-use and one-handed places, ready two daggers or handaxes, then ready a third to consume a quick-use place. Use other items to fill quick-use. Verify the small weapon can move to a free one-handed place. Fill the last compatible place and verify that an additional dagger or handaxe is rejected. Free a place, reopen or reload and retry to verify the counts are recalculated.
4. Put a scroll and focus in a pouch. Verify they use the pouch's native capacity and that selecting a spellcasting focus creates no separate equipment limit. Ready multiple quivers and a stack of ammunition while other slots are full.
5. Place a Bag of Holding inside a backpack. Try moving it directly to **Carried gear** and into an ordinary pouch outside a backpack. Attempt to nest a second Bag of Holding inside the first if the fixture permits. Check the English rule message and confirm the original locations remain accurate.
6. Try an invalid operation through each of drag-and-drop, **Move to** and **Equip**. Immediately after each rejection, compare quantities, parent containers, Equipped badges and AC.

| Category                                                    | Maximum ready at once                                                            |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Two-handed or Versatile weapon                              | 1 shared place                                                                   |
| Other one-handed weapons and shields                        | 2 shared places, including at most 1 shield                                      |
| Dagger or handaxe                                           | 2 dedicated places, then quick-use, then one-handed                              |
| Quick-use fallback                                          | 6 units total across potions, scrolls and other items with no dedicated category |
| Armor, clothes, belt, helmet, boots, cloak, gloves, bracers | 1 of each                                                                        |
| Necklace or amulet                                          | 1 shared place                                                                   |
| Ring                                                        | 2                                                                                |
| Backpack                                                    | 1                                                                                |
| Pouch and Component Pouch                                   | 2 shared places                                                                  |
| Ammunition and quivers                                      | Exempt                                                                           |

**Expected.** Equipment and derived values follow the destination. A readied shield contributes its native AC bonus and a packed shield does not. An invalid action shows an English message identifying the exceeded limit or storage rule and leaves inventory and derived values unchanged. Slot counts come from the current loadout and are recalculated on each equip or move. No scene or token is needed.

### STORE-03 Automatic Chest and off-character transfers

1. Start a D&D world as active GM with two existing disposable player characters. Verify each automatically has one private Chest. Create a new character and duplicate the first one. Confirm that both get distinct empty Chests. Reconnect and verify that existing Chests and their contents persist.
2. As a player Owner with no Actor-create permission, move an equipped shield, an attuned item and a full nested bag to Chest. Record weight, AC, attunement, equipment, item charges and contents. Inspect **All items** and the Chest panel, then close and reopen. Check that stored rows have no Use, Equip or Favorite controls and that their location tags identify Chest.
3. Retrieve the shield into Unpacked gear and then Carried gear. Attempt to retrieve a second shield into Unpacked gear or a bag while the first remains on-character. Retrieve the attunable item and confirm attunement needs to be restored explicitly. Retrieve the bag, compare the nested hierarchy, and try a partial stack. Attempt retrieval directly into a full easy-access category.
4. Open the same sheet as an Observer or another player. Change PC ownership as GM and check Chest access from both former and current owners. Repeat after changing the character name and the active GM. Open the linked and unlinked token sheets and confirm the same world-character Chest is used where the user is authorized.

**Expected.** A Chest belongs to one world character and remains accessible without scene or distance checks. Transfers preserve item data, quantities and the nested hierarchy and keep one copy total. Stored items contribute no weight, equipment bonuses or attunement. Access follows PC ownership after changes, and rejected transfers leave both inventories intact. Reset the names, ownership and inventory fixtures.

## Character advancement and identity

### LEVEL-01 Apply starting packages

1. Use a fresh actor to add a class, species and background. Choose the offered skills, starting features, and ability increases. Cancel a separate add before committing it.
2. Add a subclass and an independent feat. Inspect the header, Features, Spells and skill results.

**Expected.** The native Advancement prompts run and grant each requested entry once. Derived data reflects the selected packages. Cancel leaves the actor in its previous state. Reset the fresh fixture.

### LEVEL-02 Level up, change a choice and level down

1. Record the class level, total level, maximum HP and granted items. Enter the next level and make the offered choices. Edit one prior choice when the class provides an editable advancement.
2. Level down on a copy. First cancel, then confirm removal of granted choices on the copy. On another copy exercise the option to preserve grants when offered.
3. In a world with XP progression, update the XP value and reopen the sheet.

**Expected.** The native wizard updates the class level and applies choices on completion. Cancel preserves the starting values. The level-down outcome matches the removal option. XP persists in XP-enabled worlds. Reset the copies.

## Effects and concentration

### EFFECT-01 Manage active effects and conditions

1. Add a named test effect with a harmless reversible bonus. Edit it, disable it, enable it, then cancel a deletion followed by a confirmed deletion.
2. Apply and remove a native condition. Change exhaustion by one step and reset it. Check the linked token and actor after each change.

**Expected.** The effect list shows active and disabled entries. Prepared actor values reflect changes once. Condition and exhaustion indicators agree with the token. Cancellation preserves the effect and confirmation removes it. Restore original conditions and exhaustion.

### EFFECT-02 Concentration

1. Start a concentration spell on the test caster. Open a concentration saving throw from the Paper sheet and resolve it privately. Use the sheet control to end concentration.

**Expected.** The prompt uses the native concentration modifier and rules. Ending concentration clears the associated state and its reminder from the sheet and token. Restore the original spell slot if consumed.

## Character record and proficiencies

### RECORD-01 Details and biography

1. In **Details** open **Edit biography**. Set a distinctive rich-text biography paragraph, public document link, secret section, appearance and alignment. In the native editor set an ideal, bond, flaw and personality trait.
2. Reopen Paper and compare the Details display as Owner, Observer and Limited. Edit another biography paragraph and cancel. Reopen the native editor and compare the stored personality fields.

**Expected.** Biography, appearance and alignment are rendered in Details. The native editor retains personality fields, and enriched links resolve in the correct actor context. The secret section is available to the Owner and GM, and Limited users have identity-only access. Cancel leaves saved data intact. Reset the edited fields.

### RECORD-02 Traits, movement and skill checks

1. Adjust size, a movement mode other than walking, a sense, language, an armor or weapon proficiency, and one resistance or immunity via the Paper sheet.
2. Modify a skill's proficiency or ability and a save proficiency. Add a tool proficiency and use its native check dialog. Inspect the displayed data after closing the editors.

**Expected.** Settings persist on the correct actor or owning item. Prepared values update and the tool roll uses the selected proficiency. Restore each changed field.

## Lists and optional workflows

### LIST-01 Favorites, filters and ordering

1. Use the star buttons on two item rows. Open **Character > Favorites**, activate one, change their order and remove one. Check that the remaining entry still opens the intended item and that the star state follows the list.
2. Open **Item tools** or **Manage spellbook**. Switch between available sort and group modes, then apply an equipment or preparation filter together with a text search. Clear the criteria.

**Expected.** Favorite identity and order persist. Actions work on the intended entry. Filters combine correctly and clearing them restores the full list. Restore the initial favorites and view preferences.

### LIST-02 Independent Character searches

1. With multiple results in each group, type different name fragments into **Search weapons and cantrips** and **Search class features**. Use mixed case and leading or trailing spaces. Check that the species and feat sections do not change.
2. Search for a term with no match in either group. Clear one field at a time and verify only that group changes. With an active search, switch tabs and update a matching item's name from the other session.

**Expected.** The two Character searches filter only their own rows by name. An empty result has a message. The query stays in place after a rerender or tab switch, and the results reflect current item names.

## Optional character workflows

### OPTION-01 Bastion and Renown

1. Use a world and actor that qualify for Bastion. Open **Details > Bastion**, inspect the facility list, open a facility and use a reversible facility action on a disposable fixture.
2. Use a fixture with the Renown feature enabled and a faction entry. Open that view and apply then restore a test renown change.
3. Open a character where those features are unavailable.

**Expected.** The native workflows are reachable from Paper for qualifying actors and inactive features stay out of the way. Restore the optional features' starting data.

### OPTION-02 Return from a transformation

1. Transform a disposable character using an available D&D transformation workflow. Choose **Restore original form** on the transformed Paper sheet's Character view.

**Expected.** Native D&D restores the original actor data and token linkage. Verify the original actor still uses Paper.

## Mobile, permissions and separate windows

### MOBILE-01 Swipe routing, portrait and touch resizing

1. On a physical phone enable Swipe 2.12.4 for that client and leave mobile sheets enabled in Swipe settings. In the full Foundry client, open an owned character from Swipe's carousel, by double-tapping its linked token, and from the Actors directory.
2. In portrait, check that Paper and its close button fit the viewport. Scroll through all views, use **Move to** and open a native dialog. Drag the bottom corner with one finger to reduce both dimensions, then enlarge it again.
3. Rotate to landscape and back with the sheet still open. Repeat the gesture and confirm the edges remain reachable. Close and reopen the same actor in both orientations. Inspect the Swipe setting and try one unrelated Swipe control.
4. For a desktop regression, open Paper in a wide viewport and narrow it to 360×800 while the sheet stays open. Use the resize handle and rotate to 800×360. Use the handle again and restore the original viewport. Repeat opening a character with Swipe inactive.

**Expected.** All three opening paths use the Paper default in the full Foundry client. The window fits the actual viewport, scrolls and reflows as it is resized. The resize corner is reachable in both orientations. Swipe's saved preferences and unrelated controls remain available. Record mouse and physical touch results separately.

### ACCESS-01 Owner, Observer and detached window

1. Open the same actor as GM, Owner, Observer, Limited and a user with no access. Inspect the header and every available tab. As Observer inspect spell preparation, gear and item previews. Try changing HP, toggling Edit and using an item. Verify that the Chest is private as in **STORE-03**.
2. As Owner, use Foundry's **Pop-out** control to detach Paper. Change between all four views and both themes, edit Temp HP and run a private check while detached. Open an item's sheet and use a native item or configuration dialog, then add a test item from the compendium. Confirm each window is associated with the detached sheet.
3. From the second session change the test actor's HP or equipment and verify the detached sheet updates. Reattach and verify the same values and added item. Close and reopen to verify a single sheet and no orphaned dialogs.

| Role         | Expected access                                                                     |
| ------------ | ----------------------------------------------------------------------------------- |
| GM and Owner | Full Paper workflows on the authorized actor and Chest                              |
| Observer     | Read-only vitals, features, spell states, on-character inventory and public details |
| Limited      | Name and portrait only                                                              |
| No access    | Actor sheet unavailable                                                             |

**Expected.** The same permission rules apply in attached and detached windows. Rolls and editors open with the sheet, and document changes reach both display modes. Reset values and remove the disposable item.

## Execution record

For each new run record the build, environment, case ID, role, device, outcome and observed values or blocker. Include a screenshot or console excerpt for a failure and confirm fixture cleanup.

The records below describe earlier GM smoke tests in the Sqyre campaign with Foundry 14.370 and D&D 5e 6.1.1. The PoC tests temporarily changed Flumina's preparation and first-level slots and verified their restoration. Run the complete current suite against the intended build. Unlisted steps and cases have no result recorded here.

| Case      | Observed on 0.9.2                                                                                               | Remaining coverage                                                             |
| --------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| SHEET-01  | The deployed content-hashed 0.9.2 script loaded and Player Character opened as Paper from the Actors directory. | Linked and unlinked tokens, explicit sheet switching and non-character actors. |
| MOBILE-01 | The resize handle measured 40×40 px and mouse resizing worked at 360×800 and 800×360.                           | Physical touch, first open in each orientation and all Swipe entry points.     |
| STORE-03  | Player Character's Chest appeared in Inventory and opened without module errors.                                | Provisioning, ownership changes and item transfers in this build.              |

| Case      | Observed on PoC 1.1.0 unless noted                                                                                                                                                                                                  | Remaining coverage                                                                              |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| SPELL-01  | Aid changed between Prepared and Unprepared. Flumina's Animal Friendship changed the Druid count from 5/6 to 6/6 and back. Cantrip and always-prepared rows had no toggle.                                                          | Observer, linked grants and independent casting sources.                                        |
| SPELL-02  | A first-level override showed 0/2 and cleared after reset. Native pips changed Flumina's slots. Her first- and second-level slots ended at 4/4 and 2/2. The native book showed Wisdom as primary.                                   | Pact slots and switching the primary ability on a multiclass caster.                            |
| ITEM-01   | Imported Arrow and Aid from a compendium. Created a named consumable and an original spell. Both views updated and the disposable entries were removed. In 1.1.2, closing the picker after checking a row left the quantity at one. | Cancel both original document creation variants after entering data.                            |
| ITEM-02   | Pending live drag coverage.                                                                                                                                                                                                         | Scroll creation, nested containers, cycle rejection and transfer between fixtures.              |
| ITEM-03   | Set a test stack to four. The default split made two stacks of two. Duplication made a separate entry. Cancelling deletion preserved the item and confirming removed it.                                                            | Split at a specified amount of one and manual changes to remaining uses.                        |
| ITEM-04   | Changed the test balance from 0 to 3 gp in Manage inventory and restored 0 gp. The native currency manager opened.                                                                                                                  | Conversion, attunement, identification and their associated effects.                            |
| LEVEL-01  | Selecting Fighter opened the eight-step native wizard. Confirming cancellation left the actor at level 0 with no class entry.                                                                                                       | Completing choices and verifying granted class, species, background, subclass and feat entries. |
| LEVEL-02  | Pending live advancement coverage.                                                                                                                                                                                                  | Level up/down, editing a prior choice and XP in an XP-enabled fixture.                          |
| EFFECT-01 | Poisoned switched on and off and appeared in the Paper summary. Exhaustion changed from 0 to 1 and back.                                                                                                                            | Custom effect lifecycle and linked-token indicators.                                            |
| EFFECT-02 | The native Constitution concentration prompt produced a private roll.                                                                                                                                                               | Begin and end a spell's concentration on a disposable caster.                                   |
| COMBAT-01 | Paper showed a temporary maximum of 9 HP and the restored 0 HP. Hit Dice, Death Saves and Concentration configuration dialogs opened.                                                                                               | Persist and restore spent Hit Dice and death-save counters on a populated fixture.              |
| RECORD-01 | The biography editor opened. Appearance changes appeared on Paper and cleared after reset.                                                                                                                                          | Rich-text biography and all personality fields as Owner and Observer.                           |
| RECORD-02 | The Details, Ability settings, Special Traits, Movement and Senses editors displayed their native controls.                                                                                                                         | Save each changed proficiency and trait, then roll a tool check.                                |
| LIST-01   | The Arrow favorite appeared in the native list and disappeared after cleanup. Native Inventory exposed filter, sort and group controls.                                                                                             | Reorder multiple favorites and combine search with list filters.                                |
| OPTION-01 | Bastion and Renown controls were hidden on the level-zero test character.                                                                                                                                                           | Facility and faction operations on qualifying fixtures.                                         |
| OPTION-02 | Pending a transformed disposable linked-token fixture.                                                                                                                                                                              | Restore the original form and verify the actor and token linkage.                               |
| ACCESS-01 | The detached Paper opened HP configuration in its own window. In 1.1.2 the compendium stayed with the detached Paper and imported one Arrow. The reopened main window confirmed the inventory was empty after cleanup.              | In-place reattachment and the Observer, limited and non-GM Owner paths.                         |
