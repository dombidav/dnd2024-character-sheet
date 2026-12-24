import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { handleDocument } from '../../../src/features/bridge/documents.ts';
import { readTemplate } from '../../../src/features/bridge/templates.ts';
import { handleFile } from '../../../src/features/bridge/files.ts';
import { type StageChange } from '../../../src/features/bridge/documents.types.js';

class MockDocument {
    constructor(
        readonly documentName: string,
        readonly id: string,
        readonly name: string,
    ) {}
    get uuid() {
        return this.documentName + '.' + this.id;
    }
    // boolean-name-exempt: Foundry Document.testUserPermission is the native method under test.
    testUserPermission() {
        return true;
    }
    canUserModify() {
        return true;
    }
    toObject() {
        return {
            name: this.name,
            system: { hp: { value: 10 } },
            flags: { secret: 'hidden' },
        };
    }
    update = vi.fn(async () => this);
    delete = vi.fn(async () => this);
    createEmbeddedDocuments = vi.fn(async () => [
        new MockDocument('Item', 'sword', 'Sword'),
    ]);
    getEmbeddedCollection = vi.fn(
        () => new Map([['sword', new MockDocument('Item', 'sword', 'Sword')]]),
    );
}

function prepare() {
    const actor = new MockDocument('Actor', 'ship', 'Szirén Dal');
    const world = new Map([[actor.id, actor]]);
    const packs = new Map();
    const createDocuments = vi.fn(async () => [actor]);
    const documentClass = {
        canUserCreate: () => true,
        createDocuments,
        implementation: MockDocument,
    };
    const fromUuid = vi.fn(async (uuid: string) =>
        uuid === actor.uuid ? world.get(actor.id) : null,
    );
    vi.stubGlobal('foundry', {
        abstract: { Document: MockDocument },
        documents: { Actor: MockDocument, Item: class {} },
        utils: {
            fromUuid,
            getDocumentClass: () => documentClass,
            getRoute: (path: string) => '/' + path,
        },
    });
    vi.stubGlobal('game', {
        user: { isGM: true, can: () => true },
        world: { id: 'game' },
        documentTypes: { Actor: ['npc'], Item: ['weapon'] },
        collections: new Map([
            ['Actor', world],
            ['Item', new Map()],
        ]),
        actors: world,
        packs,
    });
    return { actor, world, packs, createDocuments, fromUuid };
}

const assertWrite = vi.fn();
const stage: StageChange = (preview, apply, isCurrent, needsConfirm) => ({
    preview,
    apply,
    isCurrent,
    needsConfirm,
});
function operation(value: unknown) {
    return value as {
        preview: Record<string, unknown>;
        apply: () => Promise<unknown>;
        isCurrent: () => Promise<boolean>;
        needsConfirm: boolean;
    };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

it('routes ship weapons to Ship Manifest and checks the live source before mounting', async () => {
    const { actor, packs } = prepare();
    Object.assign(actor, { type: 'ship-vehicle-sheet.ship' });
    const source = Object.assign(
        new MockDocument('Item', 'cannon', 'Light Cannon'),
        {
            type: 'ship-vehicle-sheet.ship-weapon',
        },
    );
    const pack = {
        collection: 'world.ship-weapon-compendium',
        documentName: 'Item',
        testUserPermission: () => true,
        getDocument: vi.fn(async () => source),
    };
    packs.set(pack.collection, pack);
    const commit = vi.fn(async () => ({
        status: 'created',
        itemUuid: 'Actor.ship.Item.new',
    }));
    const prepareWeaponImport = vi.fn(() => ({
        preview: { beforeKg: 500, afterKg: 1500 },
        commit,
    }));
    vi.stubGlobal('foundry', {
        ...foundry,
        documents: { Actor: MockDocument, Item: MockDocument },
    });
    vi.stubGlobal('game', {
        ...game,
        modules: new Map([
            [
                'ship-vehicle-sheet',
                { active: true, api: { prepareWeaponImport } },
            ],
        ]),
    });
    const args = {
        actorUuid: actor.uuid,
        packId: pack.collection,
        entryId: 'cannon',
        destination: 'armament',
        groupId: 'battery',
    };
    const change = operation(
        await handleDocument('import_item_to_actor', args, stage, assertWrite),
    );
    expect(prepareWeaponImport).toHaveBeenCalledWith(actor, source, 'battery');
    expect(change.preview).toMatchObject({ beforeKg: 500, afterKg: 1500 });
    expect(commit).not.toHaveBeenCalled();
    expect(await change.isCurrent()).toBe(true);
    await change.apply();
    expect(commit).toHaveBeenCalledOnce();
    expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    pack.getDocument.mockResolvedValueOnce({
        ...source,
        name: 'Replacement',
    } as typeof source);
    expect(await change.isCurrent()).toBe(false);
});

it('rejects upload collisions, then transfers a new asset from its verified listing', async () => {
    prepare();
    const path = 'worlds/game/portrait.png';
    const files: string[] = [];
    const upload = vi.fn(async () => ({ path, status: 'success' }));
    const browse = vi.fn(async () => ({
        target: 'worlds/game',
        private: false,
        dirs: [],
        files,
    }));
    vi.stubGlobal('foundry', {
        ...foundry,
        applications: {
            apps: { FilePicker: { implementation: { browse, upload } } },
        },
    });
    vi.stubGlobal('location', { origin: 'https://example.test' });
    const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetch);
    const args = { path, base64: 'AQID' };
    const change = operation(
        await handleFile(
            'upload_file',
            args,
            (preview, apply, needsConfirm) =>
                stage(preview, apply, undefined, needsConfirm),
            assertWrite,
        ),
    );
    expect(change.needsConfirm).toBe(true);
    expect(upload).not.toHaveBeenCalled();
    expect(await change.apply()).toEqual({ path, size: 3 });
    expect(upload).toHaveBeenCalledOnce();
    files.push(path);
    await expect(
        handleFile('upload_file', args, () => undefined, assertWrite),
    ).rejects.toThrow('already exists');
    expect(
        await handleFile('get_file', { path }, () => undefined, assertWrite),
    ).toEqual({ ...args, size: 3 });
    expect(fetch).toHaveBeenCalledOnce();
});

it('projects requested fields and paginates embedded documents through the parent', async () => {
    const { actor } = prepare();
    const result = await handleDocument(
        'get_document',
        { uuid: actor.uuid, fields: ['system.hp.value'] },
        stage,
        assertWrite,
    );
    expect(result).toMatchObject({ name: 'Szirén Dal', 'system.hp.value': 10 });
    expect(result).not.toHaveProperty('flags');
    expect(
        await handleDocument(
            'list_documents',
            { documentName: 'Item', parentUuid: actor.uuid, query: 'Sword' },
            stage,
            assertWrite,
        ),
    ).toMatchObject({ total: 1, entries: [{ uuid: 'Item.sword' }] });
    await expect(
        handleDocument(
            'list_documents',
            { documentName: 'Wall', parentUuid: actor.uuid },
            stage,
            assertWrite,
        ),
    ).rejects.toThrow('Invalid parent');
});

it('stages world and embedded creation without writing and rechecks permissions', async () => {
    const { actor, createDocuments } = prepare();
    const world = operation(
        await handleDocument(
            'create_document',
            { documentName: 'Actor', data: { name: 'Mira', type: 'npc' } },
            stage,
            assertWrite,
        ),
    );
    expect(createDocuments).not.toHaveBeenCalled();
    await world.apply();
    expect(createDocuments).toHaveBeenCalledWith(
        [{ name: 'Mira', type: 'npc' }],
        {},
    );
    const embedded = operation(
        await handleDocument(
            'create_document',
            {
                documentName: 'Item',
                parentUuid: actor.uuid,
                data: { name: 'Sword', type: 'weapon' },
            },
            stage,
            assertWrite,
        ),
    );
    expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(await embedded.isCurrent()).toBe(true);
    await embedded.apply();
    expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
        { name: 'Sword', type: 'weapon' },
    ]);
});

it('rejects a stale document and patching privileged fields', async () => {
    const { actor, world } = prepare();
    const update = operation(
        await handleDocument(
            'update_document',
            { uuid: actor.uuid, data: { name: 'New name' } },
            stage,
            assertWrite,
        ),
    );
    expect(update.needsConfirm).toBe(true);
    expect(update.preview).toMatchObject({ before: { name: 'Szirén Dal' } });
    expect(actor.update).not.toHaveBeenCalled();
    world.set(actor.id, new MockDocument('Actor', actor.id, 'Changed'));
    expect(await update.isCurrent()).toBe(false);
    await expect(
        handleDocument(
            'update_document',
            { uuid: actor.uuid, data: { 'ownership.default': 3 } },
            stage,
            assertWrite,
        ),
    ).rejects.toThrow('Unsupported field');
    await expect(
        handleDocument(
            'update_document',
            { uuid: actor.uuid, data: { items: [] } },
            stage,
            assertWrite,
        ),
    ).rejects.toThrow('Unsupported field');
});

it('reads compendium entries from the index and blocks locked pack writes', async () => {
    const { packs, createDocuments } = prepare();
    const getDocument = vi.fn();
    const pack = {
        collection: 'world.weapons',
        documentName: 'Item',
        metadata: { packageType: 'world' },
        locked: true,
        testUserPermission: () => true,
        getDocument,
        getIndex: async () =>
            new Map([
                [
                    'cannon',
                    {
                        _id: 'cannon',
                        name: 'Light Cannon',
                        type: 'weapon',
                        uuid: 'Compendium.world.weapons.Item.cannon',
                    },
                ],
            ]),
    };
    packs.set(pack.collection, pack);
    expect(
        await handleDocument(
            'list_compendium_entries',
            { packId: pack.collection, query: 'Cannon' },
            stage,
            assertWrite,
        ),
    ).toMatchObject({ total: 1, entries: [{ id: 'cannon' }] });
    expect(getDocument).not.toHaveBeenCalled();
    const args = {
        documentName: 'Item',
        packId: pack.collection,
        data: { type: 'weapon', name: 'Cannon' },
    };
    await expect(
        handleDocument('create_document', args, stage, assertWrite),
    ).rejects.toThrow('unlocked');
    pack.locked = false;
    const create = operation(
        await handleDocument('create_document', args, stage, assertWrite),
    );
    await create.apply();
    expect(createDocuments).toHaveBeenCalledWith([args.data], {
        pack: pack.collection,
    });
});

it('extracts schema details without evaluating dynamic callbacks', () => {
    prepare();
    const initial = vi.fn();
    class Actor {
        static schema = { fields: { name: { required: true, initial } } };
    }
    class Npc {
        static schema = {
            fields: { hp: { fields: { value: { min: 0, initial: 10 } } } },
        };
    }
    vi.stubGlobal('CONFIG', {
        Actor: { documentClass: Actor, dataModels: { npc: Npc } },
    });
    expect(
        readTemplate('get_sheet_template', {
            documentName: 'Actor',
            type: 'npc',
        }),
    ).toMatchObject({
        fields: { name: { required: true, initial: 'dynamic' } },
        system: { hp: { fields: { value: { min: 0, initial: 10 } } } },
    });
    expect(initial).not.toHaveBeenCalled();
});

it('limits asset paths and checks for a collision again on commit', async () => {
    prepare();
    const path = 'worlds/game/images';
    const dirs: string[] = [];
    const createDirectory = vi.fn();
    const browse = vi.fn(async () => ({
        target: 'worlds/game',
        private: false,
        dirs,
        files: [],
    }));
    vi.stubGlobal('foundry', {
        applications: {
            apps: {
                FilePicker: { implementation: { browse, createDirectory } },
            },
        },
    });
    await expect(
        handleFile(
            'get_file',
            { path: 'worlds/other/file.jpg' },
            () => undefined,
            assertWrite,
        ),
    ).rejects.toThrow('current world');
    const create = operation(
        await handleFile(
            'create_directory',
            { path },
            (preview, apply) => stage(preview, apply),
            assertWrite,
        ),
    );
    expect(createDirectory).not.toHaveBeenCalled();
    dirs.push(path);
    await expect(create.apply()).rejects.toThrow('already exists');
    expect(createDirectory).not.toHaveBeenCalled();
});
