// Google Maps facts for one place through the Maps Tools MCP: walking time from its station and
// the Google Maps link. Hours come only as generated prose, so they are linked, never parsed.
// Off unless the GOOGLE_MAPS_API_KEY secret is set; results stay in isolate memory for six hours.
import data from '../../../apps/web/assets/data/local-places.json' with {type: 'json'};

export const FACTS_PATH = '/api/place-facts';
const ENDPOINT = 'https://mapstools.googleapis.com/mcp';
const MATCH_METERS = 400;
const MEMO_MS = 6 * 3600000;

const rail = new Map(data.rail.map(row => [row.id, row]));
export const factPlaces = new Map(data.places.filter(row => rail.has(row.station) && Number.isFinite(row.lat))
    .map(row => [row.id, row]));

export const factsConfigured = env => typeof env?.GOOGLE_MAPS_API_KEY === 'string' && env.GOOGLE_MAPS_API_KEY.length > 20;

function meters(a, b) {
    const rad = Math.PI / 180;
    const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
        Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const safeUrl = value => typeof value === 'string' && value.startsWith('https://') && value.length < 600 ? value : null;
function seconds(duration) {
    const value = typeof duration === 'string' && /^\d+(\.\d+)?s$/.test(duration) ? Math.round(parseFloat(duration)) : null;
    return value > 0 ? value : null;
}

async function callTool(fetcher, key, name, args) {
    const response = await fetcher(ENDPOINT, {method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
        headers: {'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'X-Goog-Api-Key': key},
        body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/call', params: {name, arguments: args}})});
    if (!response.ok) throw new Error('maps-http');
    let text = await response.text();
    if (/^\s*(event|data):/.test(text)) text = text.split('\n').find(line => line.startsWith('data:')).slice(5);
    const result = JSON.parse(text)?.result;
    if (!result || result.isError) throw new Error('maps-error');
    const content = result.structuredContent ?? JSON.parse(result.content?.find(part => part.type === 'text')?.text ?? 'null');
    if (!content || typeof content !== 'object') throw new Error('maps-shape');
    return content;
}

export async function lookupFacts(place, station, key, fetcher, retrievedAt) {
    const found = await callTool(fetcher, key, 'search_places', {
        textQuery: (place.name + ' ' + (place.district ?? '')).trim(), languageCode: 'zh-TW', regionCode: 'TW', pageSize: 3,
        locationBias: {circle: {center: {latitude: place.lat, longitude: place.lon}, radiusMeters: 500}}});
    let match = null;
    for (const row of Array.isArray(found.places) ? found.places : []) {
        const lat = row?.location?.latitude, lon = row?.location?.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || typeof row.id !== 'string') continue;
        const gap = meters(place, {lat, lon});
        if (gap <= MATCH_METERS && (!match || gap < match.gap)) match = {gap, row};
    }
    if (!match) return {status: 'unmatched'};
    const routed = await callTool(fetcher, key, 'compute_routes', {
        origin: {latLng: {latitude: station.lat, longitude: station.lon}}, destination: {placeId: match.row.id}, travelMode: 'WALK'});
    const route = Array.isArray(routed.routes) ? routed.routes[0] ?? {} : {};
    const walkSeconds = seconds(route.duration);
    const walk = Number.isInteger(route.distanceMeters) && route.distanceMeters > 0 && route.distanceMeters < 20000 && walkSeconds
        ? {meters: route.distanceMeters, seconds: walkSeconds, from: station.id} : null;
    return {status: 'ok', source: 'google-maps', retrievedAt, walk,
        placeUrl: safeUrl(match.row.googleMapsLinks?.placeUrl),
        attribution: {title: String(match.row.attribution?.title ?? 'Google Maps').slice(0, 120), url: safeUrl(match.row.attribution?.url)}};
}

const memo = new Map();
let calls = [];
function allowCall(now, limit = 20) {
    calls = calls.filter(at => now - at < 60000);
    if (calls.length >= limit) return false;
    calls.push(now);
    return true;
}

export async function factsResponse(request, env, url, fetcher = fetch, now = Date.now) {
    if (request.method !== 'GET') return [405, {error: 'method'}];
    if (!factsConfigured(env)) {
        // Names only, never values: helps spot a mistyped secret name or a value that is not a key.
        const names = Object.keys(env ?? {}).filter(name => /GOOGLE|MAPS|TDX/i.test(name));
        const value = env?.GOOGLE_MAPS_API_KEY;
        return [200, {status: 'unconfigured', seen: names,
            reason: value === undefined ? 'missing' : typeof value !== 'string' ? 'not-text' : 'too-short'}];
    }
    const place = factPlaces.get(url.searchParams.get('id'));
    if (!place) return [404, {error: 'unknown place'}];
    const cached = memo.get(place.id);
    if (cached && now() - cached.at < cached.ttl) return [200, cached.body];
    if (!allowCall(now())) return [429, {error: 'rate-limited'}];
    let body;
    try {
        body = await lookupFacts(place, rail.get(place.station), env.GOOGLE_MAPS_API_KEY, fetcher,
            new Date(now()).toISOString().replace(/\.\d{3}Z$/, '+00:00'));
    } catch {
        body = {status: 'unavailable'};
    }
    if (memo.size >= 256) memo.delete(memo.keys().next().value);
    memo.set(place.id, {at: now(), ttl: body.status === 'unavailable' ? 60000 : MEMO_MS, body});
    return [200, body];
}
