# Ship Manifest

Ship Manifest adds a **Ship** Actor type (`ship-vehicle-sheet.ship`) to Foundry VTT v14 in D&D 5e worlds. Create a Ship from the Actors directory. The standard Vehicle type and its sheets remain independent of Ship Manifest. Existing Vehicle data can be entered into a new Ship manually.

## Use the sheet

On phones and other compact screens, the Ship Manifest opens centered at 90% of the visible viewport width and height. Rotating the screen recenters and resizes an open sheet.

The **Ship treasury** on Overview records the shared CP, SP, GP and PP balances. Owners can edit the balances in Edit mode. Treasury changes appear in the ship log.

- **Overview** shows components, station readiness, load, and the five latest events. In Edit, configure the ship name, class, captain, capacity in kg, dimensions in feet, and components. Enter current HP directly, or use `+5` to repair and `-5` to apply damage. Enter or leaving the field saves. Escape cancels the edit.
- **Crew** tracks Loyalty and Skill individually from −10 to +10. Base CQ is their average rounded down, and existing maintenance effects contribute to effective CQ. Existing ships inherit their former base CQ as both ratings. The tab also tracks a shared sailor headcount, officer and specialist roles, and stations. A GM can add officers and specialists and choose a world Actor from the Linked Actor list, which automatically supplies the new person's name. Enter a name manually for an unlinked person. Assign sailors to stations during play. Load includes 100 kg per sailor, including those incapacitated, and 150 kg per officer or specialist.
- **Cargo & Passengers** accepts manifest entries and passenger groups with a load preview. The stacked bar shows goods, people and gear, mounted components, rations, and floodwater. The bar marks capacity when overloaded. In Ship details a GM can record flooding at 1,000 kg per level. The limit for adding ordinary cargo is 150% of capacity.
- **Rations** tracks food batches by portions, mass, expiry, and recorded cost. Older Food cargo contributes to ration weight and can be converted into a batch without counting its mass twice. Expired food stays aboard until removed. The forecast accounts for expiry and applies pending meals before forecasting.
- **Combat** records GM-controlled ship turns, the crew's action budget, movement and turns, and crew reassignment. In Edit mode, create, rename, assign stations to, and remove empty weapon groups. Groups and their weapons are listed in alphabetical order. Drag weapons between groups in Edit mode. Each group has its own HP, AC and damage threshold, and a station may serve multiple groups. Existing ungrouped weapons migrate to Cannon Battery, with their current and maximum HP pooled and their mounted mass preserved. Configure each weapon's attack and damage formulas and use Ammunition to link cargo and define special effects or damage overrides, all in Edit mode. The armament lists show the formulas and recorded shot results.
- **Fire** commits one weapon and spends one round of its chosen ammunition. Weapons of the same kind share one Ship Action per turn. Each weapon can fire once, and its sailors stay committed to their station until the next turn. Roll attack and damage independently from the recorded shot. Results appear in Foundry chat and the ship log.
- **Ship Weapons** are dedicated Item documents (`ship-vehicle-sheet.ship-weapon`). The active GM's first load creates the world Ship Weapon Compendium with Light Cannon and Light Ballista templates and migrates mounted legacy weapons to individual owned Items, preserving their group, ammunition profiles, weight and statistics. In Combat Edit mode, drop a Ship Weapon from the Items directory or compendium on a weapon group to mount a copy. Owned stored weapons can be mounted again without copying. Unmounting preserves the Item under Stored ship weapons and counts its weight as cargo. Open an Item to edit its intrinsic weapon statistics, and use Mount settings and Ammunition for ship-specific setup. Item edits on the ship require Edit mode. Mounting and unmounting are recorded in the ship log.
- **Maintenance** tracks fire, leaks, flooding, cargo risks, crises, repairs, crew quality effects, and expenses. Fight fire, seal leaks, and pump water as Damage Control actions. End the ship turn for fire damage. Settle the full combat round for flooding.
- **Voyage** saves a single-route draft with pace, speed, danger, and a ration forecast. A GM rolls sea conditions before starting, then again at the configured interval. The GM requests navigation checks, and the linked navigator's owner can roll if they can edit the Ship Actor. The GM reviews each outcome and can record its consequences and delay. Advance the shared clock through the world calendar and settle meals in Rations. Voyage history remains in the Log.
- **Log** shows public notes and changes made from the sheet. It supports text, category, author and date filters. When two simultaneous saves used the same saved starting value, the Log marks their entries for review. Review current quantities before recording a correction.

In Edit mode, a GM can use **Clear Logs** to delete the ship's entire log after confirmation, including the recent activity on Overview. A **Revert** button on a supported entry applies the opposite change and adds a new `Reverted …` entry. Refunding a shot returns ammunition to cargo and preserves the shot, crew assignments and published rolls. Reverting quantities applies the opposite amount to the current balance. For other values, the original change can be reverted while its result is still current. Undo data is retained for the ten latest log entries. Added and removed rows can be reverted when the original row state and current ship constraints permit it. Compound operations open a review dialog when their saved state is still current. Older entries remain in the log.

The sheet opens in Play. An Actor Owner can switch to Edit. Observers can read it. Use a linked token to open the shared Actor from a scene. An unlinked token opens a read-only copy. When the module is disabled in a world, Foundry hides its custom Actor type until it is enabled again.

Click the ship portrait to change the Actor portrait or prototype token image. The prototype image is used when placing new tokens.

The first food batch starts ration tracking on the current Foundry world day. A GM can also start tracking with an empty stock. Advance the shared clock through the world calendar. The GM can then preview and settle completed days in Rations using the current headcount. Settlement serves edible batches in expiry order and saves stock, the settled day, and the log together. Each person aboard needs one portion per day. Rewinding the world clock preserves the last settled day.

The native D&D damage, initiative and Activity integrations require separate validation for Ship Actors.

## Build and package

```sh
npm run build:ship-vehicle-sheet
npm run test:ship-vehicle-sheet
npm run release:package -- patch ship-vehicle-sheet
```

A ZIP is created in `releases/` and its version advances from `0.0.1` by patch only. The version lives in `static/module.json`. Keep the prior archive and commit the changed manifest. For a GitHub release use `npm run publish:ship-vehicle-sheet` under the configured release policy. See [Build and release](../../docs/build-and-release.md).
