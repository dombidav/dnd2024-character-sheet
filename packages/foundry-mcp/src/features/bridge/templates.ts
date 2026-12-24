// The installed declarations type CONFIG classes as constructors. Their static
// schema is inherited from DataModel and is available on both kinds of model.
function schemaOf(model: unknown) {
    if (typeof model !== 'function' || !('schema' in model)) return;
    const schema = model.schema;
    if (schema && typeof schema === 'object' && 'fields' in schema)
        return schema.fields;
}

function describeField(field: unknown, depth: number): unknown {
    if (!field || typeof field !== 'object' || depth > 12) return;
    const result: Record<string, unknown> = {
        kind: field.constructor.name,
    };
    for (const key of [
        'required',
        'nullable',
        'min',
        'max',
        'integer',
        'step',
        'initial',
        'choices',
    ]) {
        if (!(key in field)) continue;
        const value: unknown = Reflect.get(field, key);
        // Dynamic defaults and choices may depend on the world or current user.
        // Describe their presence without invoking any system-defined callbacks.
        if (typeof value === 'function') result[key] = 'dynamic';
        else if (
            value === null ||
            ['boolean', 'number', 'string'].includes(typeof value)
        )
            result[key] = value;
        else if (
            Array.isArray(value) &&
            value.length <= 100 &&
            value.every((entry) => ['number', 'string'].includes(typeof entry))
        )
            result[key] = value;
        else if (key === 'choices' && value && typeof value === 'object')
            result[key] = Object.keys(value).slice(0, 100);
    }
    if ('fields' in field)
        result.fields = describeFields(field.fields, depth + 1);
    if ('element' in field)
        result.element = describeField(field.element, depth + 1);
    return result;
}

function describeFields(fields: unknown, depth = 0): Record<string, unknown> {
    if (!fields || typeof fields !== 'object') return {};
    return Object.fromEntries(
        Object.entries(fields).map(([name, field]) => [
            name,
            describeField(field, depth),
        ]),
    );
}

export function readTemplate(
    tool: 'get_document_types' | 'get_sheet_template',
    args: Record<string, unknown>,
) {
    const documentName = String(args.documentName);
    const types = game.documentTypes[documentName] ?? [];
    if (tool === 'get_document_types') return { documentName, types };
    const config: unknown = Reflect.get(
        Reflect.get(globalThis, 'CONFIG'),
        documentName,
    );
    if (!config || typeof config !== 'object' || !('documentClass' in config))
        throw new Error('Unsupported document schema.');
    const fields = schemaOf(config.documentClass);
    if (!fields) throw new Error('Document schema is unavailable.');
    const type = args.type;
    if (typeof type === 'string' && !types.includes(type))
        throw new Error('Unknown document type.');
    const models = 'dataModels' in config ? config.dataModels : undefined;
    const model =
        typeof type === 'string' &&
        models &&
        typeof models === 'object' &&
        Object.hasOwn(models, type)
            ? Reflect.get(models, type)
            : undefined;
    const system = schemaOf(model);
    return {
        documentName,
        type,
        types,
        fields: describeFields(fields),
        system: system ? describeFields(system) : null,
    };
}
