/**
 * Deterministic JSON encoding for model integrity checks.
 * This operates only on parsed JSON-compatible values: finite numbers,
 * strings, booleans, null, arrays and plain records.
 */
export function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value) as string;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Cannot hash a non-finite model number.');
    return JSON.stringify(value) as string;
  }
  if (Array.isArray(value)) {
    return '[' + value.map(stableJsonStringify).join(',') + ']';
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + stableJsonStringify(record[key])).join(',') + '}';
  }
  throw new Error('Model data contains a non-JSON value.');
}
