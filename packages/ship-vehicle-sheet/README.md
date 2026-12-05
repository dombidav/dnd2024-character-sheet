# Ship Manifest

Ship Manifest adds a **Ship** Actor type (`ship-vehicle-sheet.ship`) to Foundry VTT v14 in D&D 5e worlds. Create a Ship from the Actors directory. The standard Vehicle type and its sheets remain independent of Ship Manifest. Existing Vehicle data can be entered into a new Ship manually.

## Use the sheet

- **Overview** shows components, station readiness, load, and the five latest events. In Edit, configure the ship name, class, captain, capacity in kg, crew quality, and components.
- **Crew** tracks sailor groups, combined officer and specialist roles, and stations. An officer can link to a world Actor. Edit a station to set its Battle Stations preset, then apply the preset before combat. Incapacitated sailors stay aboard and have weight. They reduce the crew available to stations.
- **Cargo & Passengers** accepts manifest entries and passenger groups, with load preview for changes. The additional mass of installed components counts once. The limit for adding weight is 150% of the configured capacity.
- **Log** shows public notes and changes made from the sheet. It supports text, category, author and date filters. When two simultaneous saves used the same saved starting value, the Log marks their entries for review. Review current quantities before recording a correction.

The sheet opens in Play. An Actor Owner can switch to Edit. Observers can read it. Use a linked token to open the shared Actor from a scene. An unlinked token opens a read-only copy. When the module is disabled in a world, Foundry hides its custom Actor type until it is enabled again.

The MVP uses absolute cargo records and confirmations. Automatic transfer between documents, combat consumption, private notes and undo are later work. The native D&D damage, initiative and Activity integrations require separate validation for Ship Actors.

## Build and package

```sh
npm run build:ship-vehicle-sheet
npm run test:ship-vehicle-sheet
npm run release:package -- patch ship-vehicle-sheet
```

A ZIP is created in `releases/` and its version advances from `0.0.1` by patch only. The version lives in `static/module.json`. Keep the prior archive and commit the changed manifest. For a GitHub release use `npm run publish:ship-vehicle-sheet` under the configured release policy. See [Build and release](../../docs/build-and-release.md).
