import { type DocumentTool, type StageChange } from './documents.types.js';

function describe(pack: foundry.documents.collections.CompendiumCollection) {
    return {
        packId: pack.collection,
        label: pack.title,
        documentName: pack.documentName,
        packageType: pack.metadata.packageType,
        isLocked: pack.locked,
        folderId: pack.config.folder ?? null,
        ownership: Reflect.get(pack, 'ownership'),
    };
}

export async function handleCompendium(
    tool: Extract<DocumentTool, `${string}compendium${string}`>,
    args: Record<string, unknown>,
    stage: StageChange,
    assertWrite: () => void,
) {
    const query = String(args.query ?? '').toLocaleLowerCase();
    const limit = Number(args.limit ?? 25);
    const offset = Number(args.offset ?? 0);
    if (tool === 'list_compendiums') {
        const entries = [];
        let total = 0;
        for (const pack of game.packs.values()) {
            if (
                !pack.testUserPermission(game.user, 'OBSERVER') ||
                (args.documentName &&
                    pack.documentName !== args.documentName) ||
                (query &&
                    !pack.title.toLocaleLowerCase().includes(query) &&
                    !pack.collection.toLocaleLowerCase().includes(query))
            )
                continue;
            if (total++ >= offset && entries.length < limit)
                entries.push(describe(pack));
        }
        return { total, entries };
    }
    if (tool === 'create_compendium') {
        const name = String(args.name);
        const id = 'world.' + name;
        const type = args.documentName;
        if (
            type !== 'Actor' &&
            type !== 'Item' &&
            type !== 'JournalEntry' &&
            type !== 'Scene'
        )
            throw new Error('Unsupported compendium type.');
        if (!/^[a-z0-9][a-z0-9_-]*$/.test(name) || game.packs.has(id))
            throw new Error('Use an available lowercase compendium name.');
        const label = String(args.label);
        return stage(
            { action: tool, packId: id, label, documentName: type },
            async () => {
                assertWrite();
                const created =
                    await foundry.documents.collections.CompendiumCollection.createCompendium(
                        {
                            id,
                            name,
                            label,
                            type,
                            path: 'packs/' + name,
                            packageName: 'world',
                            packageType: 'world',
                            system: game.system.id,
                        },
                    );
                return describe(created);
            },
            () => !game.packs.has(id),
        );
    }
    const pack = game.packs.get(String(args.packId));
    if (!pack || !pack.testUserPermission(game.user, 'OBSERVER'))
        throw new Error('Compendium unavailable.');
    if (tool === 'get_compendium')
        return { ...describe(pack), size: (await pack.getIndex()).size };
    if (tool === 'list_compendium_entries') {
        const entries = [];
        let total = 0;
        const index = await pack.getIndex();
        for (const entry of index.values()) {
            if (
                (args.type && entry.type !== args.type) ||
                (query && !entry.name?.toLocaleLowerCase().includes(query))
            )
                continue;
            if (total++ >= offset && entries.length < limit)
                entries.push({
                    id: entry._id,
                    uuid: entry.uuid,
                    name: entry.name,
                    type: entry.type,
                    img: entry.img,
                });
        }
        return { total, entries };
    }
    if (
        pack.metadata.packageType !== 'world' ||
        !pack.testUserPermission(game.user, 'OWNER')
    )
        throw new Error('Only world compendiums can be changed.');
    const before = describe(pack);
    const snapshot = JSON.stringify(before);
    const isCurrent = () =>
        game.packs.get(pack.collection) === pack &&
        pack.testUserPermission(game.user, 'OWNER') &&
        JSON.stringify(describe(pack)) === snapshot;
    if (tool === 'delete_compendium') {
        if (pack.locked)
            throw new Error('Unlock this compendium before deleting it.');
        const index = await pack.getIndex();
        const contents = JSON.stringify([...index.values()]);
        return stage(
            { action: tool, pack: before, entryCount: index.size },
            async () => {
                assertWrite();
                await pack.deleteCompendium();
                return { packId: pack.collection, deleted: true };
            },
            async () =>
                JSON.stringify([...(await pack.getIndex()).values()]) ===
                    contents && isCurrent(),
            true,
        );
    }
    if (args.manageOwnership) {
        const dialog = Reflect.get(pack, 'configureOwnershipDialog');
        if (typeof dialog !== 'function')
            throw new Error('Native ownership dialog is unavailable.');
        return stage(
            { action: tool, pack: before, manageOwnership: true },
            async () => {
                assertWrite();
                await dialog.call(pack);
                return describe(pack);
            },
            isCurrent,
            true,
        );
    }
    const settings: Record<string, unknown> = {};
    if (args.isLocked !== undefined) settings.locked = args.isLocked;
    if (args.folderId !== undefined) {
        if (
            args.folderId &&
            game.folders.get(String(args.folderId))?.type !== 'Compendium'
        )
            throw new Error('A compendium folder is required.');
        settings.folder = args.folderId;
    }
    return stage(
        { action: tool, pack: before, settings },
        async () => {
            assertWrite();
            await pack.configure(settings);
            return describe(pack);
        },
        isCurrent,
        true,
    );
}
