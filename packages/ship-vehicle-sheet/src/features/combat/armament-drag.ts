export function attachArmamentDrag(
    panel: HTMLElement,
    move: ((weaponId: string, groupId: string) => void) | undefined,
    receive: (uuid: string, groupId?: string) => void,
): void {
    let dragged: string | undefined;
    if (move)
        panel.addEventListener('dragstart', (event) => {
            const target = event.target as HTMLElement | null;
            const row = target?.closest<HTMLElement>('[data-weapon-id]');
            if (!row?.dataset.weaponId || !event.dataTransfer) return;
            dragged = row.dataset.weaponId;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('application/x-ship-weapon', dragged);
            event.stopPropagation();
        });
    const allowDrop = (event: DragEvent) => {
        const target = event.target as HTMLElement | null;
        if (
            !event.dataTransfer ||
            (move && !target?.closest('[data-weapon-group]'))
        )
            return;
        if (dragged) {
            event.dataTransfer.dropEffect = 'move';
        } else event.dataTransfer.dropEffect = 'copy';
        event.preventDefault();
        event.stopPropagation();
    };
    panel.addEventListener('dragenter', allowDrop, true);
    panel.addEventListener('dragover', allowDrop, true);
    panel.addEventListener(
        'drop',
        (event) => {
            const target = event.target as HTMLElement | null;
            const groupId = target?.closest<HTMLElement>('[data-weapon-group]')
                ?.dataset.weaponGroup;
            if (move && !groupId) return;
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
            if (!move || !groupId) return;
            event.preventDefault();
            event.stopPropagation();
            const weaponId = dragged;
            dragged = undefined;
            move(weaponId, groupId);
        },
        true,
    );
    if (move)
        panel.addEventListener('dragend', () => {
            dragged = undefined;
        });
}
