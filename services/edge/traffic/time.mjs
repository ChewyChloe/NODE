// Asia/Taipei has no daylight saving time, so a fixed +08:00 offset is exact.
export const TAIPEI_OFFSET_MS = 8 * 3600000;
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const ISO = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?$/i;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export class SchemaError extends Error {}

/** Timetable clock "HH:MM" or "HH:MM:SS" to seconds after midnight. */
export function clockSeconds(value) {
    const match = typeof value === 'string' ? CLOCK.exec(value) : null;
    if (!match) throw new SchemaError('invalid timetable clock');
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0);
}

/** ISO 8601 instant in epoch ms. Returns null when the value carries no offset. */
export function parseIso(value) {
    if (typeof value !== 'string') throw new SchemaError('timestamp must be text');
    const match = ISO.exec(value.trim());
    if (!match) throw new SchemaError('invalid timestamp');
    if (!match[1]) return null;
    let text = value.trim().replace(' ', 'T');
    // Keep millisecond precision and truncate further digits, as the planning service does.
    text = text.replace(/(\.\d{3})\d+/, '$1').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
    const ms = Date.parse(text);
    if (!Number.isFinite(ms)) throw new SchemaError('invalid timestamp');
    return ms;
}

/** Like parseIso, but an instant without an offset is an error. */
export function sourceEpoch(value) {
    const ms = parseIso(value);
    if (ms === null) throw new SchemaError('source timezone missing');
    return ms;
}

export function isServiceDay(value) {
    const match = typeof value === 'string' ? DAY.exec(value) : null;
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.toISOString().slice(0, 10) === value;
}

/** Epoch ms of local midnight in Taipei for YYYY-MM-DD. */
export function dayStart(day) {
    if (!isServiceDay(day)) throw new SchemaError('invalid service day');
    return Date.parse(day + 'T00:00:00Z') - TAIPEI_OFFSET_MS;
}

/** Calendar fields of an instant as seen in Taipei. */
export function taipeiParts(ms) {
    const local = new Date(ms + TAIPEI_OFFSET_MS);
    return {
        date: local.toISOString().slice(0, 10),
        hour: local.getUTCHours(),
        weekday: local.getUTCDay(), // Sunday = 0
        seconds: local.getUTCHours() * 3600 + local.getUTCMinutes() * 60 + local.getUTCSeconds()
    };
}

export function addDays(day, count) {
    return new Date(dayStart(day) + TAIPEI_OFFSET_MS + count * 86400000).toISOString().slice(0, 10);
}

/** Strict key lookup: a missing key or a non-object container is a schema error. */
export function req(container, key) {
    if (container === null || typeof container !== 'object' || !(key in container)) {
        throw new SchemaError('missing field ' + String(key));
    }
    return container[key];
}

export function isInt(value) {
    return typeof value === 'number' && Number.isInteger(value);
}

export function firstMin(rows, key) {
    return rows.reduce((best, row) => (best === undefined || key(row) < key(best) ? row : best), undefined);
}

export function firstMax(rows, key) {
    return rows.reduce((best, row) => (best === undefined || key(row) > key(best) ? row : best), undefined);
}
