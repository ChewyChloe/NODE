// Restaurant price level and per-person range from Google Places (New), like Google Maps shows.
// Off unless the GOOGLE_PLACES_KEY secret is set: every lookup is a paid request.
// Only restaurants in the app's own place list can be asked for; text from Google is shown as Google's.
import places from '../../../apps/web/assets/data/local-places.json' with {type: 'json'};

export const PRICE_PATH = '/api/places/price';
const ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';
const FIELDS = 'places.id,places.displayName,places.location,places.priceLevel,places.priceRange,places.googleMapsUri';
const LEVELS = {PRICE_LEVEL_FREE: 0, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4};
const MAX_METERS = 150;
const MEMO_MS = 10 * 60000;

export const restaurants = new Map(places.places.filter(row => row.id.startsWith('tour-restaurant_'))
    .map(row => [row.id, {name: row.name, address: row.address ?? '', lat: row.lat, lon: row.lon}]));

export const configured = env => typeof env?.GOOGLE_PLACES_KEY === 'string' && env.GOOGLE_PLACES_KEY.length > 20;

function meters(a, b) {
    const rad = Math.PI / 180;
    const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
        Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

const money = value => {
    const units = Number(value?.units);
    return value?.currencyCode === 'TWD' && Number.isInteger(units) && units >= 0 && units < 100000 ? units : null;
};

/** Keep only a match at the expected spot; anything else is treated as not found. */
export function readPrice(body, place, checkedAt) {
    const row = Array.isArray(body?.places) ? body.places[0] : null;
    const lat = row?.location?.latitude, lon = row?.location?.longitude;
    if (!row || !Number.isFinite(lat) || !Number.isFinite(lon) || meters(place, {lat, lon}) > MAX_METERS) {
        return {available: true, found: false, checkedAt};
    }
    const level = Object.hasOwn(LEVELS, row.priceLevel) ? LEVELS[row.priceLevel] : null;
    const from = money(row.priceRange?.startPrice), to = money(row.priceRange?.endPrice);
    const maps = typeof row.googleMapsUri === 'string' && row.googleMapsUri.startsWith('https://') ? row.googleMapsUri : null;
    return {available: true, found: true, level, range: from === null ? null : {from, to}, maps,
        name: typeof row.displayName?.text === 'string' ? row.displayName.text.slice(0, 80) : null,
        source: 'Google 地圖', checkedAt};
}

const memo = new Map();
let calls = [];
export function allowCall(now = Date.now(), limit = 30) {
    calls = calls.filter(at => now - at < 60000);
    if (calls.length >= limit) return false;
    calls.push(now);
    return true;
}

export async function priceResponse(request, env, url, fetcher = fetch, now = Date.now) {
    if (request.method !== 'GET') return [405, {error: 'method'}];
    if (!configured(env)) return [200, {available: false}];
    const id = url.searchParams.get('id');
    const place = restaurants.get(id);
    if (!place) return [404, {error: 'unknown-place'}];
    const cached = memo.get(id);
    if (cached && now() - cached.at < MEMO_MS) return [200, cached.body];
    if (!allowCall(now())) return [429, {error: 'rate-limited'}];
    let response;
    try {
        response = await fetcher(ENDPOINT, {method: 'POST', headers: {'Content-Type': 'application/json',
            'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY, 'X-Goog-FieldMask': FIELDS},
        body: JSON.stringify({textQuery: (place.name + ' ' + place.address).trim(), languageCode: 'zh-TW', regionCode: 'TW',
            maxResultCount: 1, locationBias: {circle: {center: {latitude: place.lat, longitude: place.lon}, radius: MAX_METERS}}})});
    } catch {
        return [502, {error: 'price-unavailable'}];
    }
    if (!response.ok) return [502, {error: 'price-unavailable'}];
    let body;
    try { body = readPrice(await response.json(), place, now()); } catch { return [502, {error: 'price-unavailable'}]; }
    memo.set(id, {at: now(), body});
    return [200, body];
}
