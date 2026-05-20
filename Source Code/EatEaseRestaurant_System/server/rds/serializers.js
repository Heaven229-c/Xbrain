export function toPlain(record) {
    if (!record) return null;
    const plain = typeof record.toJSON === "function" ? record.toJSON() : record;
    return {
        _id: plain.id,
        ...plain,
    };
}

export function toPlainList(records) {
    return records.map(toPlain);
}

export function normalizeCategoryIds(value) {
    if (!value) return [];
    return Array.isArray(value) ? value.filter(Boolean) : [value];
}

export function isLegacyObjectId(value) {
    return typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value);
}
