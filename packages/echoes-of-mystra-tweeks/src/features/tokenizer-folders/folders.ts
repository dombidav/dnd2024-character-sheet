const TOKENIZER_ID = 'tokenizer-2';
const LOCATION_KEYS = [
    'pc-save-location',
    'npc-save-location',
    'paste-location',
    'reusable-mask-location',
    'wildcard-set-location',
    'generated-frame-location',
    'avatar-pc-save-location',
    'avatar-npc-save-location',
];

/** Use read-only checks for Tokenizer's existing data folders on player clients. */
export function registerTokenizerFolders(): void {
    const module = game.modules.get(TOKENIZER_ID);
    if (
        !module?.active ||
        typeof module.version !== 'string' ||
        !/^3\.1\.[0-3]$/.test(module.version)
    )
        return;
    // Tokenizer captures this constructor while its module imports. Mutate its static method
    // rather than replacing CONFIG's class, which would leave that captured reference intact.
    const Picker = foundry.applications.apps.FilePicker.implementation;
    const createDirectory = Picker.createDirectory;
    Picker.createDirectory = function (source, target, options) {
        if (
            source === 'data' &&
            game.user?.isGM === false &&
            game.user.can('FILES_BROWSE') &&
            isTokenizerDirectory(target)
        ) {
            // Tokenizer 3.1.0-3.1.3 repeatedly creates every parent even when it exists.
            // Sqyre rejects player creation independently of upload permission. Browsing
            // verifies the folder without writing or hiding genuine missing-folder errors.
            return Picker.browse(source, target, options);
        }
        return createDirectory.call(this, source, target, options);
    };
}

function isTokenizerDirectory(target: string): boolean {
    const path = normalizeDataPath(target);
    if (!path) return false;
    if (isPathOrParent(path, 'tokenizer/_masks')) return true;
    if (isPathOrParent(path, 'tokenizer/_cache')) return true;
    // This is a cold file-operation path, not a render hook. Reading the eight current
    // settings avoids a stale path cache and extra setting-change listeners.
    for (const key of LOCATION_KEYS) {
        const location = normalizeDataPath(
            game.settings.get(TOKENIZER_ID, key),
        );
        if (!location) continue;
        if (isPathOrParent(path, location)) return true;
        if (
            key === 'wildcard-set-location' &&
            (path === `${location}/pc` || path === `${location}/npc`)
        )
            return true;
    }
    return false;
}

function isPathOrParent(path: string, location: string): boolean {
    return location === path || location.startsWith(`${path}/`);
}

function normalizeDataPath(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const match = value.trim().match(/^(?:\[([^\]]+)\]\s*)?(.*)$/);
    if (!match || (match[1] && match[1] !== 'data')) return null;
    let path: string;
    try {
        path = decodeURIComponent(match[2]!).replace(/^\/+|\/+$/g, '');
    } catch {
        return null;
    }
    if (!path || path.includes('\\') || path.includes('://')) return null;
    if (path.split('/').some((part) => !part || part === '.' || part === '..'))
        return null;
    return path;
}
