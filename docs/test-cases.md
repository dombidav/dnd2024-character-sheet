# Paper Character Sheet manual test cases

These cases cover the workflows added after PoC 1.0.5. Run each case on the Paper Character Sheet. Native item, effect, and configuration dialogs may open from it. The selected character sheet stays Paper throughout.

## Test setup

1. Record the build version or commit, Foundry version, D&D version, browser, tester role and test world. Use Foundry 14.370 and D&D 5e 6.1.1 for the first run.
2. Work in a test world or with disposable actors and tokens. Prepare an owner, an observer and a GM. Use a second owned actor for transfers and a linked token for checking state on the canvas.
3. Set up a level 3 prepared caster with a class and subclass, species and background, one prepared spell, one unprepared spell, one always-prepared spell, one cantrip and both ordinary and Pact slots. Include a granted spell if available. Make a copy before testing advancement.
4. Give the caster a shield, two stackable consumables, an item with limited uses, an attunable unidentified magic item, two containers (one nested), and several coins. Record item identities and quantities, charges, coins, HP, Hit Dice, spell slots and active effects. Keep a second actor available as a transfer destination.
5. For every destructive case, use an item or effect created for that case. Cancel the first confirmation where specified. Restore the recorded values or reset the disposable fixture at the end of the group. Reopen the Paper sheet to check persistence. Record each case as Pass, Fail or Blocked with observed values or the exact blocker.

## Spellbook

### SPELL-01 Prepare and unprepare

1. Open Spells and record the preparation count and limit for the prepared caster.
2. Prepare the unprepared spell from its list row. Unprepare the previously prepared spell. Reload the sheet.
3. Inspect the cantrip, the always-prepared spell, and a spell granted by a linked activity. Try the same flow as Observer.

Expected outcome: Both changes persist and affect the appropriate preparation count. The other casting source's count is unchanged. Always-prepared, cantrip and granted entries follow the D&D rules for their casting source. Observer can read the statuses. Restore the original preparations as Owner.

### SPELL-02 Configure slots and casting

1. Change the remaining slots with the pips in Manage Spellbook. Open Configure spell slots to change the maximum. Repeat with a Pact pool.
2. Use a multiclass caster with two different casting abilities. In **Manage spellbook**, mark another class as the primary spellcasting ability. Record the new attack modifier and save DC. Inspect the available choice on a single-class caster as well.

Expected outcome: Each pool displays the stored counts. Attack and save DC come from the D&D system after the ability change. The class-managed caster follows the restrictions of the native editor. Restore the original pools and ability.

## Inventory and owned documents

### ITEM-01 Add from the browser and create

1. Use the Add controls from Inventory and Spells to open the compendium browser. Add one ordinary item and one leveled spell to the test actor.
2. Create an original test item and a test spell from their respective views. Open each native item sheet and confirm the owner and type.

Expected outcome: The actor receives one embedded document per addition and each appears in the relevant view. The just-created documents can be updated from the Paper Sheet. A cancelled creation adds nothing. Remove the four test entries during fixture reset.

### ITEM-02 Drag, move and transfer items

1. Drag a compendium item to Inventory and a compendium spell to Spells. Drag a spell onto Inventory and inspect the result.
2. Move an owned test item into a bag, move it to a nested bag, then move it back out. Attempt to move the outer bag inside its descendant.
3. Copy a test item to the second actor. Then transfer a separate test item using the D&D move behavior. Check both inventories.

Expected outcome: Valid drops use normal D&D import, scroll, and container behavior. The nested cycle is rejected. A copy preserves the original and a move leaves one copy total. Both actors show coherent quantities and capacity. Restore the disposable inventories.

### ITEM-03 Edit counts, split, duplicate and delete

1. Set a stack to four and split off one item. Manually change a limited-use item's remaining charges and reopen the sheet.
2. Duplicate a test item. Start deletion and cancel. Start deletion again and confirm.

Expected outcome: The split results are three and one. Remaining charges persist. Duplicate creates a distinct embedded item. The cancelled deletion preserves the copy and confirmed deletion removes it. Restore the original stack and charges.

### ITEM-04 Attunement, identification and money

1. Identify a test magic item with the GM. Attune and unattune it as Owner, recording the actor's attunement total and any item-granted effect.
2. Change a denomination in **Item tools** with the native window in Edit mode. Open **Manage coins** and exercise the conversion controls. Reopen Inventory.

Expected outcome: The item follows the native permissions, attunement limit and effect behavior. The stored denominations match the currency dialog. Restore item flags and coins.

### STORE-01 View and manage containers

1. Give a test character a backpack with a nested pouch and an item in each. Open **Inventory > Manage inventory** as Owner and Observer at desktop and narrow window widths.
2. Switch between **All items** and **Containers**. Search for an item inside the pouch. Compare the location, current capacity and units with the native container sheet.
3. Add a Backpack and a Pouch. Rename one, close the sheet and reopen it. Remove the empty test container. Try removing a populated container and check that its items survive.
4. Move a stack between bags with **Move to**, including a partial stack. Drag another item between two visible locations. Attempt to move a bag into its own descendant and to exceed a configured capacity.

Expected outcome: The Paper views show every item once and container capacities follow D&D. Names persist and the previous name remains visible. Invalid moves preserve the original quantities, parent links and equipment state. Observer can inspect on-character contents with no mutation controls.

### STORE-02 Equip from storage and enforce loadout limits

1. Move a shield from a backpack into **Carried gear**, then move it out. Record the native AC and Equipped status each time. Repeat with a weapon and check **Weapons & cantrips**.
2. Fill the six quick-use places with mixed consumables and loot. Attempt a seventh by dragging and by **Move to**. Confirm that an ordinary pouch and a Component Pouch use both pouch places while ammunition and quivers are exempt.
3. With two dedicated small weapons, add a dagger or handaxe. Fill quick-use and then one-handed places, checking the fallback order. Free a quick-use place and verify that a one-handed weapon can take the newly available place. Try a second shield and a second two-handed or Versatile weapon.
4. Place a Bag of Holding inside a backpack, then attempt to move it directly to Carried gear. Verify that a rejected move shows the applicable rule in English.

Expected outcome: Native equipment state and derived values follow the destination. Limits are recalculated with current quantities. Invalid operations leave inventory and derived values unchanged. The UI does not require a token or scene.

### STORE-03 Automatic Chest and off-character transfers

1. Start a D&D world as active GM with two existing disposable player characters. Verify each automatically has one private Chest. Create a new character and duplicate the first one. Confirm that both get distinct empty Chests. Reconnect and verify that existing Chests and their contents persist.
2. As a player owner with no Actor-create permission, move an equipped shield and a full nested bag to Chest. Record weight, AC, equipment, item charges and contents. Close and reopen the sheet, then retrieve both. Try a partial stack and a retrieval that would exceed an easy-access limit.
3. Open the same sheet as an Observer or another player. Change PC ownership as GM and check the Chest access from both former and current owners. Repeat after changing the character name and GMs.

Expected outcome: A Chest belongs to one world character, including when opened via a token, and remains accessible without scene or distance checks. A successful move preserves documents, quantities and the nested hierarchy. Stored items contribute no weight or bonuses to the character. Rejected transfers do not copy or lose anything. Players cannot see another character's stored items without owner permission.

## Character advancement and identity

### LEVEL-01 Apply starting packages

1. Use a fresh actor to add a class, species and background. Choose the offered skills, starting features, and ability increases. Cancel a separate add before committing it.
2. Add a subclass and an independent feat. Inspect the header, Features, Spells and skill results.

Expected outcome: The native Advancement prompts run and grant each requested entry once. Derived data reflects the selected packages. Cancel leaves the actor in its previous state. Reset the fresh fixture.

### LEVEL-02 Level up, change a choice and level down

1. Record the class level, total level, maximum HP and granted items. Enter the next level and make the offered choices. Edit one prior choice when the class provides an editable advancement.
2. Level down on a copy. First cancel, then confirm removal of granted choices on the copy. On another copy exercise the option to preserve grants when offered.
3. In a world with XP progression, update the XP value and reopen the sheet.

Expected outcome: The native wizard updates the class level and applies choices on completion. Cancel preserves the starting values. The level-down outcome matches the removal option. XP persists in XP-enabled worlds. Reset the copies.

## Effects and combat configuration

### EFFECT-01 Manage active effects and conditions

1. Add a named test effect with a harmless reversible bonus. Edit it, disable it, enable it, then cancel a deletion followed by a confirmed deletion.
2. Apply and remove a native condition. Change exhaustion by one step and reset it. Check the linked token and actor after each change.

Expected outcome: The effect list shows active and disabled entries. Prepared actor values reflect changes once. Condition and exhaustion indicators agree with the token. Cancellation preserves the effect and confirmation removes it. Restore original conditions and exhaustion.

### EFFECT-02 Concentration

1. Start a concentration spell on the test caster. Open a concentration saving throw from the Paper sheet and resolve it privately. Use the sheet control to end concentration.

Expected outcome: The prompt uses the native concentration modifier and rules. Ending concentration clears the associated state and its reminder from the sheet and token. Restore the original spell slot if consumed.

### COMBAT-01 HP, Hit Dice and death-save configuration

1. Open the native HP configuration. Temporarily change maximum HP, then view the effective maximum in the sheet header.
2. Open the Hit Dice configuration and adjust a spent die. Open the death saves configuration and set a success and failure.

Expected outcome: The Paper sheet refreshes the effective maximum, dice counts and death-save counters from native data. Restore all original values and verify from the reopened sheet.

## Character record and proficiencies

### RECORD-01 Details and biography

1. Set a distinctive biography paragraph, appearance, ideal, bond, flaw and personality trait. Save, reopen and inspect as the Owner and Observer.

Expected outcome: The fields persist and enriched biography content follows native permissions. Reset all edited fields.

### RECORD-02 Traits, movement and skill checks

1. Adjust size, a movement mode other than walking, a sense, language, an armor or weapon proficiency, and one resistance or immunity via the Paper sheet.
2. Modify a skill's proficiency or ability and a save proficiency. Add a tool proficiency and use its native check dialog. Inspect the displayed data after closing the editors.

Expected outcome: Settings persist on the correct actor or owning item. Prepared values update and the tool roll uses the selected proficiency. Restore each changed field.

## Lists and optional workflows

### LIST-01 Favorites, filters and ordering

1. Use the star buttons on two item rows. Open **Character > Favorites**, activate one, change their order and remove one. Check that the remaining entry still opens the intended item and that the star state follows the list.
2. Open **Item tools** or **Manage spellbook**. Switch between available sort and group modes, then apply an equipment or preparation filter together with a text search. Clear the criteria.

Expected outcome: Favorite identity and order persist. Actions work on the intended entry. Filters combine correctly and clearing them restores the full list. Restore the initial favorites and view preferences.

### OPTION-01 Bastion and Renown

1. Use a world and actor that qualify for Bastion. Open **Details > Bastion**, inspect the facility list, open a facility and use a reversible facility action on a disposable fixture.
2. Use a fixture with the Renown feature enabled and a faction entry. Open that view and apply then restore a test renown change.
3. Open a character where those features are unavailable.

Expected outcome: The native workflows are reachable from Paper for qualifying actors and inactive features stay out of the way. Restore the optional features' starting data.

### OPTION-02 Return from a transformation

1. Transform a disposable character using an available D&D transformation workflow. Choose **Restore original form** on the transformed Paper sheet's Character view.

Expected outcome: Native D&D restores the original actor data and token linkage. Verify the original actor still uses Paper.

## Permission and window checks for new routes

### MOBILE-01 Swipe routing, portrait and touch resizing

1. Enable Swipe 2.12.4 and leave its mobile sheets enabled in Swipe settings. In the full Foundry client on a phone, open an owned character from Swipe's character carousel and by double-tapping a linked token. Open the same actor from the Actors directory.
2. With the phone held in portrait, check that the Paper window and its close button fit the viewport, and scroll far enough to reach the lower sections of the sheet. Drag the bottom corner to reduce both width and height, then enlarge it again.
3. Rotate to a short landscape viewport and back. Try resizing again and confirm that the edges remain reachable. Open the sheet in a wide viewport and narrow the viewport while it stays open, then try the resize handle again. Verify that Swipe's other controls are still available.

Expected outcome: All three opening paths use the Paper default. The window uses the actual viewport and its content reflows as the window is resized. Scrolling and opening dialogs still work on a resized window. The test applies to the full Foundry client because Swipe's standalone page does not load Foundry modules.

### ACCESS-01 Owner, Observer and detached window

1. Reopen each new mutation entry point as Observer, then as a user with limited access. Check that no mutation is offered and only permitted information is visible.
2. Detach the Owner's Paper sheet. Open one of the new native configuration dialogs and add a test item via the compendium. Close or cancel it, then reattach and confirm the sheet updates in place.

Expected outcome: Native permissions apply in both windows. Child dialogs open with the sheet and document updates reach the detached and attached views. Remove the disposable item during fixture reset.

## Execution record

The GM smoke test used the Sqyre campaign on Foundry 14.370 and D&D 5e 6.1.1. It used the designated Player Character and temporarily changed Flumina's preparation and first-level slots. Her original preparation and slots were confirmed after the run. The table records what the live run exercised. Run the unverified steps on fixtures with the required data and permissions.

| Case | Observed on PoC 1.1.0 unless noted | Remaining coverage |
| --- | --- | --- |
| SPELL-01 | Aid changed between Prepared and Unprepared. Flumina's Animal Friendship changed the Druid count from 5/6 to 6/6 and back. Cantrip and always-prepared rows had no toggle. | Observer, linked grants and independent casting sources. |
| SPELL-02 | A first-level override showed 0/2 and cleared after reset. Native pips changed Flumina's slots. Her first- and second-level slots ended at 4/4 and 2/2. The native book showed Wisdom as primary. | Pact slots and switching the primary ability on a multiclass caster. |
| ITEM-01 | Imported Arrow and Aid from a compendium. Created a named consumable and an original spell. Both views updated and the disposable entries were removed. In 1.1.2, closing the picker after checking a row left the quantity at one. | Cancel both original document creation variants after entering data. |
| ITEM-02 | Pending live drag coverage. | Scroll creation, nested containers, cycle rejection and transfer between fixtures. |
| ITEM-03 | Set a test stack to four. The default split made two stacks of two. Duplication made a separate entry. Cancelling deletion preserved the item and confirming removed it. | Split at a specified amount of one and manual changes to remaining uses. |
| ITEM-04 | Changed the test balance from 0 to 3 gp in Manage inventory and restored 0 gp. The native currency manager opened. | Conversion, attunement, identification and their associated effects. |
| LEVEL-01 | Selecting Fighter opened the eight-step native wizard. Confirming cancellation left the actor at level 0 with no class entry. | Completing choices and verifying granted class, species, background, subclass and feat entries. |
| LEVEL-02 | Pending live advancement coverage. | Level up/down, editing a prior choice and XP in an XP-enabled fixture. |
| EFFECT-01 | Poisoned switched on and off and appeared in the Paper summary. Exhaustion changed from 0 to 1 and back. | Custom effect lifecycle and linked-token indicators. |
| EFFECT-02 | The native Constitution concentration prompt produced a private roll. | Begin and end a spell's concentration on a disposable caster. |
| COMBAT-01 | Paper showed a temporary maximum of 9 HP and the restored 0 HP. Hit Dice, Death Saves and Concentration configuration dialogs opened. | Persist and restore spent Hit Dice and death-save counters on a populated fixture. |
| RECORD-01 | The biography editor opened. Appearance changes appeared on Paper and cleared after reset. | Rich-text biography and all personality fields as Owner and Observer. |
| RECORD-02 | The Details, Ability settings, Special Traits, Movement and Senses editors displayed their native controls. | Save each changed proficiency and trait, then roll a tool check. |
| LIST-01 | The Arrow favorite appeared in the native list and disappeared after cleanup. Native Inventory exposed filter, sort and group controls. | Reorder multiple favorites and combine search with list filters. |
| OPTION-01 | Bastion and Renown controls were hidden on the level-zero test character. | Facility and faction operations on qualifying fixtures. |
| OPTION-02 | Pending a transformed disposable linked-token fixture. | Restore the original form and verify the actor and token linkage. |
| ACCESS-01 | The detached Paper opened HP configuration in its own window. In 1.1.2 the compendium stayed with the detached Paper and imported one Arrow. The reopened main window confirmed the inventory was empty after cleanup. | In-place reattachment and the Observer, limited and non-GM Owner paths. |
