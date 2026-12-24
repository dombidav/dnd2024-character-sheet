import { type DiagnosticEvent } from './diagnostics.types.js';

export const diagnosticsStart = '{"type":"diagnostics","version":1}';

/** Strip common credential formats and URL parameters before transport or storage. */
export function cleanDiagnostic(text: string, limit: number): string {
    return text
        .slice(0, limit * 2)
        .replace(/(?:https?|wss?):\/\/[^\s/@]+@/gi, '[redacted]@')
        .replace(/[?#][^\s)]+/g, '')
        .replace(/\b(?:bearer|basic)\s+\S+/gi, '[redacted]')
        .replace(
            /\b(?:password|passwd|token|secret|api[_-]?key|session(?:id)?|authorization|cookie)\b["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
            '[redacted]',
        )
        .replace(/\b[a-f0-9]{32,}\b/gi, '[redacted]')
        .replace(
            /\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\b/g,
            '[redacted]',
        )
        .replace(/\p{Cc}/gu, (char) => (char === '\n' ? char : ' '))
        .slice(0, limit);
}

export function parseDiagnostic(text: string): DiagnosticEvent | undefined {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return;
    }
    if (
        !value ||
        typeof value !== 'object' ||
        Object.keys(value).length !== 6 ||
        !('type' in value) ||
        value.type !== 'diagnostic' ||
        !('severity' in value) ||
        (value.severity !== 'error' && value.severity !== 'warning') ||
        !('source' in value) ||
        (value.source !== 'window' &&
            value.source !== 'promise' &&
            value.source !== 'foundry' &&
            value.source !== 'notification' &&
            value.source !== 'console') ||
        !('message' in value) ||
        typeof value.message !== 'string' ||
        !value.message ||
        value.message.length > 512 ||
        !('stack' in value) ||
        typeof value.stack !== 'string' ||
        value.stack.length > 768 ||
        !('dropped' in value) ||
        typeof value.dropped !== 'number' ||
        !Number.isSafeInteger(value.dropped) ||
        value.dropped < 0 ||
        value.dropped > 1_000_000
    )
        return;
    return {
        type: 'diagnostic',
        severity: value.severity,
        source: value.source,
        message: cleanDiagnostic(value.message, 512),
        stack: cleanDiagnostic(value.stack, 768),
        dropped: value.dropped,
    };
}
