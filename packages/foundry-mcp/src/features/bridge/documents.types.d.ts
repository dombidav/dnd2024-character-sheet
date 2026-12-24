import { type BridgeTool } from '@template/module-common';

export type DocumentTool = Extract<
    BridgeTool,
    | 'list_documents'
    | 'get_document'
    | 'create_document'
    | 'update_document'
    | 'delete_document'
    | 'import_item_to_actor'
    | 'list_compendiums'
    | 'get_compendium'
    | 'list_compendium_entries'
    | 'create_compendium'
    | 'configure_compendium'
    | 'delete_compendium'
>;

export type StageChange = (
    preview: Record<string, unknown>,
    apply: () => Promise<unknown>,
    recheck?: () => boolean | Promise<boolean>,
    needsConfirm?: boolean,
) => unknown;

export interface ShipApi {
    prepareWeaponImport(
        actor: foundry.documents.Actor,
        source: foundry.documents.Item,
        groupId?: string,
    ): {
        preview: object;
        commit: () => Promise<unknown>;
    };
}
