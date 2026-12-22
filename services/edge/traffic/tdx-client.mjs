// TDX client with a per-isolate request budget. Only sanitized errors leave this module.
export const BASE = 'https://tdx.transportdata.tw';
const TOKEN_PATH = '/auth/realms/TDXConnect/protocol/openid-connect/token';
export const ALLOWED_PREFIXES = ['/api/basic/', '/api/tourism/service/odata/'];

export class ProviderFailure extends Error {
    constructor(reason, http = null, retryAfter = null) {
        super(reason);
        this.reason = reason;
        this.http = http;
        this.retryAfter = retryAfter;
    }
    status() {
        return {status: 'unavailable', reason: this.reason, http: this.http};
    }
}

/** Transport errors. The transport throws these instead of returning provider text. */
export class HttpError extends Error {
    constructor(status, retryAfter = null) {
        super('http ' + status);
        this.code = status;
        this.retryAfter = retryAfter;
    }
}
export class NetworkError extends Error {}

/** Seconds to wait for a short 429 (missing or at most 3 s), else null. */
export function shortWait(header) {
    if (header === null || header === undefined || String(header).trim() === '') return 1;
    const numeric = Number(header);
    return Number.isFinite(numeric) && numeric >= 0 && numeric <= 3 ? Math.max(numeric, 0.5) : null;
}
export function retryDelay(header) {
    if (header !== null && header !== undefined && String(header).trim() !== '') {
        const numeric = Number(header);
        if (!Number.isNaN(numeric)) return Number.isFinite(numeric) ? Math.max(30, numeric) : 60;
        const date = Date.parse(header);
        if (Number.isFinite(date)) return Math.max(30, (date - Date.now()) / 1000);
    }
    return 60;
}

export class TDXClient {
    constructor(transport, {budget = 24, perMinute = 4, clock = () => performance.now() / 1000,
        sleep = seconds => new Promise(done => setTimeout(done, seconds * 1000)), credentials,
        maxBudget = 60, maxPerMinute = 6, spacing = 0} = {}) {
        if (!(Number.isInteger(budget) && budget >= 1 && budget <= maxBudget &&
              Number.isInteger(perMinute) && perMinute >= 1 && perMinute <= maxPerMinute)) {
            throw new RangeError('invalid local TDX budget');
        }
        this.transport = transport;
        this.budget = budget;
        this.perMinute = perMinute;
        this.clock = clock;
        this.sleep = sleep;
        this.credentials = credentials || (() => [undefined, undefined]);
        this.calls = [];
        this.token = null;
        this.expires = 0;
        this.cooldown = 0;
        this.cooldownHttp = null;
        this.cache = new Map();
        this.attempts = 0;
        this.failures = 0;
        this.consecutive = 0;
        this.queue = Promise.resolve();
        // Minimum seconds between provider calls, so a burst stays under TDX's per-second limit.
        this.spacing = spacing;
        this.last = -Infinity;
    }

    async request(path, headers = null, data = null) {
        const now = this.clock();
        while (this.calls.length && now - this.calls[0] >= 3600) this.calls.shift();
        if (now < this.cooldown) throw new ProviderFailure('cooldown', this.cooldownHttp);
        if (this.calls.length >= this.budget ||
            this.calls.filter(stamp => now - stamp < 60).length >= this.perMinute) {
            throw new ProviderFailure('local-budget');
        }
        const gap = this.spacing - (now - this.last);
        if (gap > 0) await this.sleep(gap);
        this.last = this.clock();
        this.calls.push(now);
        this.attempts += 1;
        try {
            const response = await this.transport(BASE + path, headers, data);
            this.consecutive = 0;
            return response;
        } catch (error) {
            this.failures += 1;
            if (error instanceof HttpError) {
                const status = error.code;
                let wait = null;
                if (status === 429) {
                    // A short or missing Retry-After is TDX's per-second limit: pause briefly and let load() retry once.
                    // Only a long Retry-After puts the whole client into cooldown.
                    wait = shortWait(error.retryAfter);
                    this.cooldown = now + (wait ?? retryDelay(error.retryAfter));
                    this.cooldownHttp = 429;
                } else if (status >= 500) this.providerFailure(now);
                const reason = {400: 'invalid-request', 401: 'authentication', 403: 'permission',
                    404: 'endpoint', 429: 'rate-limit'}[status] || 'provider';
                throw new ProviderFailure(reason, status, wait);
            }
            if (error instanceof NetworkError) {
                this.providerFailure(now);
                throw new ProviderFailure('network');
            }
            throw new ProviderFailure('schema');
        }
    }

    providerFailure(now) {
        this.consecutive += 1;
        if (this.consecutive >= 3) {
            this.cooldown = now + 30;
            this.cooldownHttp = null;
        }
    }

    async accessToken() {
        if (this.token && this.clock() < this.expires) return this.token;
        const [client, secret] = this.credentials();
        if (!client || !secret) throw new ProviderFailure('needs-credentials');
        const body = new URLSearchParams({grant_type: 'client_credentials', client_id: client, client_secret: secret}).toString();
        const issued = this.clock();
        let payload;
        try {
            payload = await this.request(TOKEN_PATH, {'Content-Type': 'application/x-www-form-urlencoded'}, body);
        } catch (error) {
            if (error instanceof ProviderFailure && (error.http === 400 || error.http === 401)) {
                throw new ProviderFailure('invalid-credentials', error.http);
            }
            throw error;
        }
        const plain = payload !== null && typeof payload === 'object' && !Array.isArray(payload);
        const token = plain ? payload.access_token : undefined;
        const ttl = plain ? payload.expires_in : undefined;
        if (typeof token !== 'string' || !token || !Number.isInteger(ttl) || ttl < 1 || ttl > 86400) {
            throw new ProviderFailure('token-schema');
        }
        this.token = token;
        this.expires = issued + ttl - Math.min(30, ttl / 4);
        return token;
    }

    /** Serialized like the planning service's lock, so one isolate never races its own token. */
    get(path, ttl) {
        const run = this.queue.then(() => this.load(path, ttl));
        this.queue = run.catch(() => {});
        return run;
    }

    async load(path, ttl) {
        // Only TDX data APIs: the basic transport tree and the tourism OData service (activities).
        if (typeof path !== 'string' || !ALLOWED_PREFIXES.some(prefix => path.startsWith(prefix)) ||
            [...path].some(char => char.charCodeAt(0) < 33 || char.charCodeAt(0) > 126)) {
            throw new ProviderFailure('invalid-request');
        }
        const existing = this.cache.get(path);
        if (existing && existing[0] > this.clock()) return [existing[1], existing[2]];
        let payload;
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                payload = await this.request(path, {Authorization: 'Bearer ' + await this.accessToken()});
                break;
            } catch (error) {
                if (!attempt && error.reason === 'rate-limit' && error.retryAfter !== null) {
                    await this.sleep(error.retryAfter + 0.05);
                    continue;
                }
                if (attempt || !['authentication', 'provider', 'network'].includes(error.reason)) throw error;
                if (error.reason === 'authentication') this.token = null;
                else if (error.reason === 'provider' && (error.http || 0) < 500) throw error;
                else await this.sleep(0.5 * 2 ** attempt);
            }
        }
        const stamp = Date.now();
        if (this.cache.size >= 64) this.cache.delete(this.cache.keys().next().value);
        this.cache.set(path, [this.clock() + ttl, payload, stamp]);
        return [payload, stamp];
    }

    health() {
        const now = this.clock();
        return {attempts: this.attempts, failures: this.failures,
            tokenCached: Boolean(this.token && this.expires > now),
            tokenRefreshInSeconds: Math.max(0, Math.trunc(this.expires - now)),
            localHourlyBudget: this.budget, localMinuteBudget: this.perMinute,
            providerQuota: 'unknown', cooldownSeconds: Math.max(0, Math.trunc(this.cooldown - now))};
    }
}
