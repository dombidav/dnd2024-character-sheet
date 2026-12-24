import { DocumentUtils } from '@template/foundry-core';
import { documentNames } from '@template/module-common';
import {
    type DocumentTool,
    type StageChange,
    type ShipApi,
} from './documents.types.js';
import { handleCompendium } from './compendiums.ts';

const shipType = 'ship-vehicle-sheet.ship';
const weaponType = 'ship-vehicle-sheet.ship-weapon';
const embeddedParents: Record<string, string> = {
    Item: 'Actor',
    JournalEntryPage: 'JournalEntry',
    Token: 'Scene',
    Wall: 'Scene',
    Tile: 'Scene',
    Region: 'Scene',
    Note: 'Scene',
    AmbientLight: 'Scene',
    AmbientSound: 'Scene',
    Drawing: 'Scene',
    MeasuredTemplate: 'Scene',
};
const allowedFields: Record<string, readonly string[]> = {
    Actor: ['name', 'type', 'img', 'system', 'folder', 'sort'],
    Item: ['name', 'type', 'img', 'system', 'folder', 'sort'],
    JournalEntry: ['name', 'folder', 'sort'],
    JournalEntryPage: [
        'name',
        'type',
        'sort',
        'title',
        'text',
        'src',
        'image',
        'video',
        'system',
    ],
    Scene: [
        'name',
        'folder',
        'sort',
        'background',
        'foreground',
        'width',
        'height',
        'padding',
        'grid',
        'navigation',
        'navName',
        'navOrder',
        'darkness',
        'environment',
        'fog',
        'journal',
        'journalEntryPage',
        'playlist',
        'playlistSound',
        'thumb',
    ],
    Token: [
        'name',
        'actorId',
        'actorLink',
        'x',
        'y',
        'width',
        'height',
        'texture',
        'rotation',
        'elevation',
        'hidden',
        'sight',
        'light',
        'disposition',
        'displayName',
        'displayBars',
        'bar1',
        'bar2',
        'alpha',
    ],
    Wall: [
        'c',
        'move',
        'sight',
        'light',
        'sound',
        'dir',
        'door',
        'ds',
        'threshold',
    ],
    Tile: [
        'x',
        'y',
        'width',
        'height',
        'texture',
        'rotation',
        'elevation',
        'hidden',
        'alpha',
        'sort',
        'locked',
        'occlusion',
    ],
    Region: ['name', 'color', 'shapes', 'elevation', 'visibility', 'locked'],
    Note: [
        'x',
        'y',
        'entryId',
        'pageId',
        'text',
        'texture',
        'iconSize',
        'textAnchor',
        'fontFamily',
        'fontSize',
        'textColor',
        'global',
        'elevation',
    ],
    AmbientLight: [
        'x',
        'y',
        'rotation',
        'elevation',
        'hidden',
        'config',
        'walls',
        'vision',
    ],
    AmbientSound: [
        'x',
        'y',
        'elevation',
        'hidden',
        'path',
        'radius',
        'volume',
        'walls',
        'repeat',
        'easing',
    ],
    Drawing: [
        'x',
        'y',
        'shape',
        'text',
        'fontFamily',
        'fontSize',
        'textColor',
        'rotation',
        'elevation',
        'hidden',
        'locked',
        'sort',
        'fillType',
        'fillColor',
        'strokeWidth',
        'strokeColor',
    ],
    MeasuredTemplate: [
        'x',
        'y',
        't',
        'angle',
        'distance',
        'direction',
        'width',
        'fillColor',
        'borderColor',
        'texture',
        'elevation',
        'hidden',
    ],
};

function isAllowed(doc: foundry.abstract.Document): boolean {
    return (
        documentNames.some((name) => name === doc.documentName) &&
        doc.testUserPermission(game.user, 'OBSERVER')
    );
}

async function resolve(uuid: string) {
    const doc = await foundry.utils.fromUuid(uuid);
    if (!DocumentUtils.isDocument(doc) || doc.uuid !== uuid || !isAllowed(doc))
        throw new Error('Document unavailable.');
    return doc;
}

function summary(doc: foundry.abstract.Document) {
    return {
        uuid: doc.uuid,
        id: doc.id,
        documentName: doc.documentName,
        name: 'name' in doc ? doc.name : undefined,
        type: 'type' in doc ? doc.type : undefined,
    };
}

function checkPack(packId: string, documentName: string) {
    const pack = game.packs.get(packId);
    if (
        !pack ||
        pack.metadata.packageType !== 'world' ||
        pack.documentName !== documentName ||
        pack.locked ||
        !pack.testUserPermission(game.user, 'OWNER')
    )
        throw new Error(
            'A writable, unlocked world compendium of the correct type is required.',
        );
    return pack;
}

function checkWritable(
    doc: foundry.abstract.Document,
    action: 'update' | 'delete',
    data?: Record<string, unknown>,
) {
    if (!doc.canUserModify(game.user, action, data))
        throw new Error('Document permission denied.');
    const root = doc.parent ?? doc;
    if (root.pack) checkPack(root.pack, root.documentName);
    if (root instanceof foundry.documents.Actor && root.isToken)
        throw new Error('Synthetic actors cannot be modified.');
    if (
        doc instanceof foundry.documents.Item &&
        doc.type === weaponType &&
        doc.parent
    )
        throw new Error('Owned ship weapons require Ship Manifest operations.');
    if (
        doc instanceof foundry.documents.Actor &&
        doc.type === shipType &&
        data &&
        Object.keys(data).some((key) => key.split('.')[0] === 'system')
    )
        throw new Error('Ship state requires Ship Manifest operations.');
}

function checkData(
    name: string,
    data: Record<string, unknown>,
    isCreate: boolean,
) {
    const allowed = allowedFields[name];
    if (!allowed) throw new Error('Unsupported document type.');
    for (const key of Object.keys(data)) {
        const field = key.split('.')[0]!;
        if (
            !allowed.includes(field) ||
            (!isCreate && field === 'type') ||
            (isCreate && key.includes('.'))
        )
            throw new Error('Unsupported field or update operation.');
    }
    if (
        isCreate &&
        ['Actor', 'Item', 'JournalEntry', 'JournalEntryPage', 'Scene'].includes(
            name,
        ) &&
        (typeof data.name !== 'string' || !data.name.trim())
    )
        throw new Error('A document name is required.');
    if (
        isCreate &&
        ['Actor', 'Item', 'JournalEntryPage'].includes(name) &&
        (typeof data.type !== 'string' ||
            !game.documentTypes[name]?.includes(data.type))
    )
        throw new Error('Select a registered document type.');
    if (isCreate && data.type === shipType && 'system' in data)
        throw new Error('Create a ship with its native defaults.');
}

function readDocument(doc: foundry.abstract.Document, fields?: string[]) {
    const source = doc.toObject();
    const result: Record<string, unknown> = summary(doc);
    for (const key of fields ?? allowedFields[doc.documentName] ?? []) {
        const parts = key.split('.');
        let value: unknown = source;
        for (const part of parts) {
            if (
                !value ||
                typeof value !== 'object' ||
                !Object.hasOwn(value, part) ||
                ['prototype', 'constructor', '__proto__'].includes(part)
            ) {
                value = undefined;
                break;
            }
            value = Reflect.get(value, part);
        }
        if (value !== undefined) result[key] = value;
    }
    return result;
}

async function importItem(args: Record<string, unknown>, stage: StageChange) {
    const actor = await resolve(String(args.actorUuid));
    const pack = game.packs.get(String(args.packId));
    if (
        !(actor instanceof foundry.documents.Actor) ||
        actor.isToken ||
        actor.pack ||
        !actor.canUserModify(game.user, 'update') ||
        !pack ||
        pack.documentName !== 'Item' ||
        !pack.testUserPermission(game.user, 'OBSERVER')
    )
        throw new Error(
            'A world Actor and accessible Item compendium are required.',
        );
    const source = await pack.getDocument(String(args.entryId));
    if (!(source instanceof foundry.documents.Item))
        throw new Error('Item unavailable.');
    const sourceSnapshot = JSON.stringify(source.toObject());
    const actorSnapshot = JSON.stringify(actor.toObject());
    const isCurrent = async () => {
        const current = await pack.getDocument(source.id);
        return (
            game.packs.get(pack.collection) === pack &&
            pack.testUserPermission(game.user, 'OBSERVER') &&
            current === source &&
            JSON.stringify(current.toObject()) === sourceSnapshot &&
            game.actors.get(actor.id) === actor &&
            actor.canUserModify(game.user, 'update') &&
            JSON.stringify(actor.toObject()) === actorSnapshot
        );
    };
    const preview = {
        action: 'import_item_to_actor',
        actor: summary(actor),
        source: summary(source),
    };
    if (actor.type === shipType || source.type === weaponType) {
        if (
            actor.type !== shipType ||
            source.type !== weaponType ||
            !args.destination
        )
            throw new Error(
                'Ship weapon imports require a ship, a ship weapon and an explicit destination.',
            );
        const module = game.modules.get('ship-vehicle-sheet');
        const api =
            module?.active && 'api' in module
                ? (module.api as ShipApi)
                : undefined;
        if (typeof api?.prepareWeaponImport !== 'function')
            throw new Error('Update Ship Manifest to enable weapon imports.');
        const prepared = api.prepareWeaponImport(
            actor,
            source,
            args.groupId as string | undefined,
        );
        return stage(
            { ...preview, ...prepared.preview },
            prepared.commit,
            isCurrent,
            true,
        );
    }
    if (args.destination)
        throw new Error(
            'Only ship weapons have a cargo or armament destination.',
        );
    return stage(
        preview,
        async () => {
            const data = game.items.fromCompendium(source, {
                keepId: false,
                clearOwnership: true,
                clearFolder: true,
            });
            const [created] = await actor.createEmbeddedDocuments('Item', [
                data,
            ]);
            if (!created) throw new Error('Foundry did not create an Item.');
            return summary(created);
        },
        isCurrent,
    );
}

export async function handleDocument(
    tool: DocumentTool,
    args: Record<string, unknown>,
    stage: StageChange,
    assertWrite: () => void,
) {
    if (tool === 'import_item_to_actor') return importItem(args, stage);
    if (tool === 'list_documents' || tool === 'create_document') {
        const name = String(args.documentName);
        const parent = args.parentUuid
            ? await resolve(String(args.parentUuid))
            : undefined;
        if (parent && embeddedParents[name] !== parent.documentName)
            throw new Error('Invalid parent for this document type.');
        const collection = parent
            ? parent.getEmbeddedCollection(name)
            : game.collections.get(name);
        if (!collection)
            throw new Error('This document type requires a parent.');
        if (tool === 'list_documents') {
            const query = String(args.query ?? '').toLocaleLowerCase();
            const offset = Number(args.offset ?? 0),
                limit = Number(args.limit ?? 25);
            const entries = [];
            let total = 0;
            for (const doc of collection.values()) {
                if (
                    !isAllowed(doc) ||
                    (args.type &&
                        (!('type' in doc) || doc.type !== args.type)) ||
                    (query &&
                        (!('name' in doc) ||
                            !String(doc.name)
                                .toLocaleLowerCase()
                                .includes(query)))
                )
                    continue;
                if (total++ >= offset && entries.length < limit)
                    entries.push(summary(doc));
            }
            return { total, entries };
        }
        const data = args.data as Record<string, unknown>;
        checkData(name, data, true);
        if (parent) {
            checkWritable(parent, 'update');
            if (
                parent instanceof foundry.documents.Actor &&
                (parent.type === shipType || data.type === weaponType)
            )
                throw new Error(
                    'Ship weapons must be imported through Ship Manifest.',
                );
        }
        const pack = args.packId
            ? checkPack(String(args.packId), name)
            : undefined;
        const documentClass = foundry.utils.getDocumentClass(name);
        if (!parent && !documentClass?.canUserCreate(game.user))
            throw new Error('Document creation is unavailable.');
        const snapshot = parent && JSON.stringify(parent.toObject());
        return stage(
            {
                action: tool,
                documentName: name,
                packId: pack?.collection,
                parentUuid: parent?.uuid,
                data,
            },
            async () => {
                assertWrite();
                const created = parent
                    ? await parent.createEmbeddedDocuments(name, [data])
                    : await documentClass!.createDocuments.call(
                          documentClass!.implementation,
                          [data],
                          pack ? { pack: pack.collection } : {},
                      );
                if (!created[0])
                    throw new Error('Foundry did not create the document.');
                return summary(created[0]);
            },
            async () => {
                if (pack && checkPack(pack.collection, name) !== pack)
                    return false;
                if (!parent) return !!documentClass?.canUserCreate(game.user);
                const current = await resolve(String(args.parentUuid));
                checkWritable(current, 'update');
                return (
                    current === parent &&
                    JSON.stringify(current.toObject()) === snapshot
                );
            },
        );
    }
    if (
        tool === 'get_document' ||
        tool === 'update_document' ||
        tool === 'delete_document'
    ) {
        const doc = await resolve(String(args.uuid));
        if (tool === 'get_document')
            return readDocument(doc, args.fields as string[] | undefined);
        const isDelete = tool === 'delete_document';
        const data = args.data as Record<string, unknown> | undefined;
        if (data) checkData(doc.documentName, data, false);
        const action = isDelete ? 'delete' : 'update';
        checkWritable(doc, action, data);
        const snapshot = JSON.stringify(doc.toObject());
        const preview = {
            action: tool,
            target: summary(doc),
            changes: data,
            before: data && readDocument(doc, Object.keys(data)),
        };
        return stage(
            preview,
            async () => {
                assertWrite();
                const result = isDelete
                    ? await doc.delete()
                    : await doc.update(data!);
                if (!result)
                    throw new Error('Foundry did not apply the change.');
                return { uuid: args.uuid, action };
            },
            async () => {
                const current = await resolve(String(args.uuid));
                checkWritable(current, action, data);
                return (
                    current === doc &&
                    JSON.stringify(current.toObject()) === snapshot
                );
            },
            true,
        );
    }
    return handleCompendium(tool, args, stage, assertWrite);
}
