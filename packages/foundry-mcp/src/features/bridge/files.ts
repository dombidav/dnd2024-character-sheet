const maxBytes = 256 * 1024;
const assetFile = /\.(?:png|jpe?g|webp|gif|avif|ogg|mp3|wav|webm|mp4)$/i;

function worldPath(path: string) {
    const root = `worlds/${game.world.id}`;
    if (!path) return root;
    if (path !== root && !path.startsWith(root + '/'))
        throw new Error('Only assets in the current world are accessible.');
    if (
        path
            .split('/')
            .some(
                (part) =>
                    part.startsWith('.') ||
                    part.endsWith('.') ||
                    /[*<>|"[\]{}]/.test(part),
            ) ||
        path.split('/')[2]?.toLowerCase() === 'packs'
    )
        throw new Error('Unsupported asset path.');
    return path;
}

function decodePath(path: string) {
    try {
        return decodeURIComponent(path);
    } catch {
        throw new Error('Invalid asset path returned by Foundry.');
    }
}

async function browse(path: string) {
    if (!game.user.can('FILES_BROWSE'))
        throw new Error('File browsing is disabled.');
    const picker = foundry.applications.apps.FilePicker.implementation;
    const result = await picker.browse('data', path, { wildcard: false });
    if (decodePath(result.target) !== path || result.private)
        throw new Error('The requested directory is unavailable.');
    return result;
}

async function readFile(path: string) {
    const directory = path.slice(0, path.lastIndexOf('/'));
    const listing = await browse(directory);
    if (!listing.files.some((file) => decodePath(file) === path))
        throw new Error('Asset not found.');
    const url = new URL(
        foundry.utils.getRoute(
            path.split('/').map(encodeURIComponent).join('/'),
        ),
        location.origin,
    );
    if (url.origin !== location.origin)
        throw new Error('Only same-origin assets can be read.');
    const response = await fetch(url, {
        mode: 'same-origin',
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok || !response.body) throw new Error('Asset read failed.');
    if (Number(response.headers.get('content-length')) > maxBytes) {
        await response.body.cancel();
        throw new Error('Asset exceeds 256 KiB.');
    }
    const reader = response.body.getReader();
    let size = 0;
    let binary = '';
    try {
        while (true) {
            const { done: isDone, value } = await reader.read();
            if (isDone) break;
            size += value.byteLength;
            if (size > maxBytes) {
                await reader.cancel();
                throw new Error('Asset exceeds 256 KiB.');
            }
            for (let index = 0; index < value.length; index += 8192)
                binary += String.fromCharCode(
                    ...value.subarray(index, index + 8192),
                );
        }
    } finally {
        reader.releaseLock();
    }
    return { path, size, base64: btoa(binary) };
}

export async function handleFile(
    tool:
        | 'get_file_capabilities'
        | 'list_files'
        | 'get_file'
        | 'create_directory'
        | 'upload_file',
    args: Record<string, unknown>,
    stage: (
        preview: Record<string, unknown>,
        apply: () => Promise<unknown>,
        needsConfirm?: boolean,
    ) => unknown,
    assertWrite: () => void,
) {
    const root = worldPath('');
    if (tool === 'get_file_capabilities') {
        const canBrowse = game.user.can('FILES_BROWSE');
        const canUpload = canBrowse && game.user.can('FILES_UPLOAD');
        return {
            sources: ['data'],
            root,
            canBrowse,
            canRead: canBrowse,
            canCreateDirectory: canUpload,
            canUpload,
            canDelete: false,
            canOverwrite: false,
            canMove: false,
            maxFileBytes: maxBytes,
        };
    }
    const path = worldPath(String(args.path));
    if (tool === 'list_files') {
        const listing = await browse(path);
        const offset = Number(args.offset ?? 0);
        const limit = Number(args.limit ?? 25);
        const entries: { kind: string; path: string }[] = [];
        for (const kind of ['directory', 'file']) {
            for (const entry of kind === 'directory'
                ? listing.dirs
                : listing.files) {
                const child = decodePath(entry);
                if (
                    !child.startsWith(path + '/') ||
                    child.slice(path.length + 1).includes('/') ||
                    (kind === 'file' && !assetFile.test(child))
                )
                    continue;
                try {
                    worldPath(child);
                } catch {
                    continue;
                }
                entries.push({ kind, path: child });
            }
        }
        return {
            path,
            total: entries.length,
            entries: entries.slice(offset, offset + limit),
        };
    }
    if (path === root || (tool !== 'create_directory' && !assetFile.test(path)))
        throw new Error('Only supported media assets are accessible.');
    if (tool === 'get_file') return readFile(path);
    const directory = path.slice(0, path.lastIndexOf('/'));
    async function checkDestination() {
        const listing = await browse(directory);
        if (
            [...listing.files, ...listing.dirs].some(
                (entry) =>
                    decodePath(entry).toLowerCase() === path.toLowerCase(),
            )
        )
            throw new Error('The destination already exists.');
        if (!game.user.can('FILES_UPLOAD'))
            throw new Error('File uploads are disabled.');
        assertWrite();
    }
    await checkDestination();
    if (tool === 'create_directory')
        return stage({ action: tool, path }, async () => {
            await checkDestination();
            await foundry.applications.apps.FilePicker.implementation.createDirectory(
                'data',
                path,
            );
            return { path };
        });
    const bytes = Uint8Array.from(atob(String(args.base64)), (character) =>
        character.charCodeAt(0),
    );
    const file = new File([bytes], path.slice(directory.length + 1));
    return stage(
        { action: tool, path, size: bytes.byteLength },
        async () => {
            await checkDestination();
            const result =
                await foundry.applications.apps.FilePicker.implementation.upload(
                    'data',
                    directory,
                    file,
                    {},
                    { notify: false },
                );
            if (!result || result.status !== 'success')
                throw new Error('Foundry rejected the upload.');
            return { path: result.path, size: bytes.byteLength };
        },
        true,
    );
}
