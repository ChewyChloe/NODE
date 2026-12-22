// Bounded public-source queries. Provider secrets never leave the Worker.
import {HttpError, NetworkError, TDXClient} from './tdx-client.mjs';
import {SchemaError} from './time.mjs';

const WALK = 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/';
const WEATHER = 'https://api.open-meteo.com/v1/forecast';
const CULTURE = 'https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=6';
const LIMIT = 8_000_000;

/** fetch-based transport: redirects, oversize bodies and non-JSON are errors, never provider text. */
export function jsonTransport(fetcher = fetch) {
    return async (url, headers = null, data = null) => {
        let response;
        try {
            response = await fetcher(url, {method: data === null ? 'GET' : 'POST', body: data ?? undefined, redirect: 'manual',
                headers: {'User-Agent': 'NODE-Corridor-Edge/0.3', Accept: 'application/json', ...(headers || {})},
                signal: AbortSignal.timeout(7000)});
        } catch {
            throw new NetworkError('network');
        }
        if (response.status < 200 || response.status >= 300) {
            // 400 只記錄到 Worker log 方便除錯（不回傳給 App，也不含授權標頭）。
            if (response.status === 400) {
                const note = await response.text().catch(() => '');
                console.warn('provider 400', new URL(url).pathname, note.slice(0, 300));
            } else await response.body?.cancel();
            throw new HttpError(response.status, response.headers.get('Retry-After'));
        }
        let raw;
        try {
            raw = await response.text();
        } catch {
            throw new NetworkError('network');
        }
        if (raw.length > LIMIT) throw new SchemaError('provider response exceeds local limit');
        try {
            return JSON.parse(raw);
        } catch {
            throw new SchemaError('invalid JSON');
        }
    };
}

function failure(error) {
    return {status: 'unavailable', http: error instanceof HttpError ? error.code : null};
}

/** Time-bounded memo per isolate. Failures are cached for at most 45 seconds. */
export class Memo {
    constructor(clock = () => performance.now() / 1000) {
        this.clock = clock;
        this.entries = new Map();
    }
    async get(key, ttl, load) {
        const hit = this.entries.get(key);
        if (hit && hit[0] > this.clock()) return hit[1];
        const value = await load();
        if (this.entries.size >= 128) this.entries.delete(this.entries.keys().next().value);
        const lifetime = value.status === 'unavailable' ? Math.min(ttl, 45) : ttl;
        this.entries.set(key, [this.clock() + lifetime, value]);
        return value;
    }
}

export function publicSources({transport = jsonTransport(), memo = new Memo(), now = () => Date.now(),
    wait = ms => new Promise(done => setTimeout(done, ms)), weatherDisabled = false} = {}) {
    // The public foot router allows about one request a second.
    let lastWalk = 0;
    let walkQueue = Promise.resolve();
    const spaced = task => {
        const run = walkQueue.then(async () => {
            const gap = 1100 - (Date.now() - lastWalk);
            if (gap > 0) await wait(gap);
            lastWalk = Date.now();
            return task();
        });
        walkQueue = run.catch(() => {});
        return run;
    };

    /** 文化部展演資訊（展覽），免金鑰；TDX 活動查不到時的備援。只留桃園市的列。 */
    function culture() {
        return memo.get('culture-exhibitions', 3600, async () => {
            try {
                const rows = await transport(CULTURE);
                if (!Array.isArray(rows)) throw new SchemaError('culture feed');
                return {status: 'ok', retrievedAt: now(),
                    rows: rows.filter(row => row?.showInfo?.some?.(show => typeof show?.location === 'string' && show.location.startsWith('桃園市')))};
            } catch (error) {
                return failure(error);
            }
        });
    }

    function walk(a, b) {
        return memo.get(JSON.stringify(['foot', a.lat, a.lon, b.lat, b.lon]), 3600, () => spaced(async () => {
            try {
                const payload = await transport(`${WALK}${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`);
                if (payload.code !== 'Ok') throw new SchemaError('no foot route');
                const route = payload.routes[0];
                const geometry = route.geometry;
                if (geometry.type !== 'LineString' || !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2 ||
                    !(Number.isFinite(route.duration) && route.duration > 0 && Number.isFinite(route.distance) && route.distance > 0)) {
                    throw new SchemaError('invalid foot route');
                }
                return {status: 'ok', mode: 'walk', from: a.id, to: b.id,
                    seconds: Math.ceil(route.duration), meters: Math.round(route.distance),
                    geometry, source: 'FOSSGIS / OpenStreetMap', retrievedAt: now()};
            } catch (error) {
                return {...failure(error), from: a.id, to: b.id};
            }
        }));
    }

    function weather(node) {
        if (weatherDisabled) return Promise.resolve({status: 'disabled'});
        return memo.get(JSON.stringify(['weather', node.lat, node.lon]), 600, async () => {
            try {
                const query = new URLSearchParams({latitude: node.lat, longitude: node.lon,
                    current: 'temperature_2m,precipitation,weather_code', timezone: 'Asia/Taipei'});
                const value = await transport(WEATHER + '?' + query);
                const current = value.current;
                const units = value.current_units;
                const temperature = current.temperature_2m;
                const precipitation = current.precipitation;
                if (!Number.isFinite(temperature) || !Number.isFinite(precipitation) || precipitation < 0) throw new SchemaError('invalid weather');
                if (value.timezone !== 'Asia/Taipei') throw new SchemaError('unexpected weather timezone');
                if (typeof current.time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(current.time)) throw new SchemaError('invalid observation time');
                const observation = Date.parse(current.time + (current.time.length === 16 ? ':00' : '') + '+08:00');
                const age = (now() - observation) / 1000;
                if (!(age >= -900 && age <= 2700)) return {status: 'stale', observationTime: current.time, source: 'Open-Meteo'};
                return {status: 'ok', temperature, precipitation,
                    weatherCode: current.weather_code ?? null, temperatureUnit: units.temperature_2m, rainUnit: units.precipitation,
                    observationTime: current.time, timezone: value.timezone, source: 'Open-Meteo', retrievedAt: now()};
            } catch (error) {
                return failure(error);
            }
        });
    }

    return {walk, weather, culture};
}

const budget = (value, fallback) => {
    const parsed = Number.parseInt(value ?? '', 10);
    return Number.isInteger(parsed) ? parsed : fallback;
};

/** TDX credentials stay Worker secrets. The isolate budget is a guard, not the provider's quota. */
export function tdxFromEnv(env, transport = jsonTransport()) {
    return new TDXClient(transport, {
        budget: budget(env.NODE_TDX_HOURLY_BUDGET, 120),
        perMinute: budget(env.NODE_TDX_MINUTE_BUDGET, 5) /* the TDX key allows 5 calls a minute */,
        maxBudget: 600, maxPerMinute: 60, spacing: 0.25,
        credentials: () => [env.TDX_CLIENT_ID, env.TDX_CLIENT_SECRET]
    });
}
