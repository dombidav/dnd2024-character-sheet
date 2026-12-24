export function attachArmamentDrag(
    panel: HTMLElement,
    move: (weaponId: string, groupId: string) => void,
    receive: (uuid: string, groupId?: string) => void,
): void {
    let dragged: string | undefined;
    panel.addEventListener('dragstart', (event) => {
        const target = event.target as HTMLElement | null;
        const row = target?.closest<HTMLElement>('[data-weapon-id]');
        if (!row?.dataset.weaponId || !event.dataTransfer) return;
        dragged = row.dataset.weaponId;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-ship-weapon', dragged);
        event.stopPropagation();
    });
    panel.addEventListener(
        'dragover',
        (event) => {
            const target = event.target as HTMLElement | null;
            if (!event.dataTransfer) return;
            if (dragged) {
                if (!target?.closest('[data-weapon-group]')) return;
                event.dataTransfer.dropEffect = 'move';
            } else if (!event.dataTransfer.types.includes('text/plain')) return;
            else event.dataTransfer.dropEffect = 'copy';
            event.preventDefault();
            event.stopPropagation();
        },
        true,
    );
    panel.addEventListener(
        'drop',
        (event) => {
            const target = event.target as HTMLElement | null;
            const groupId = target?.closest<HTMLElement>('[data-weapon-group]')
                ?.dataset.weaponGroup;
            if (!dragged) {
                if (!event.dataTransfer) return;
                event.preventDefault();
                event.stopPropagation();
                const data =
                    foundry.applications.ux.TextEditor.implementation.getDragEventData(
                        event,
                    );
                if (data.type === 'Item' && typeof data.uuid === 'string')
                    receive(data.uuid, groupId);
                return;
            }
            if (!groupId) return;
            event.preventDefault();
            event.stopPropagation();
            const weaponId = dragged;
            dragged = undefined;
            move(weaponId, groupId);
        },
        true,
    );
    panel.addEventListener('dragend', () => {
        dragged = undefined;
    });
}
