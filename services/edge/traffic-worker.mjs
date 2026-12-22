// NODE Worker: static Web App plus read-only traffic evidence computed at the edge.
import {KEYLESS_PATHS, TRAFFIC_PATHS, trafficResponse} from './traffic/handler.mjs';
import {jsonTransport, Memo, publicSources, tdxFromEnv} from './traffic/providers.mjs';
import timetables from '../planning/data/timetables.json' with {type: 'json'};
import {withSnapshot, withWalkSnapshot} from './traffic/snapshot.mjs';
import {AI_PATHS, aiResponse} from './ai/handler.mjs';
import {PRICE_PATH, priceResponse} from './places/price.mjs';
import {accountResponse, isAccountPath} from './account/handler.mjs';
import {FACTS_PATH, factsResponse} from './places/facts.mjs';
import {DONATION_PATH, donationResponse} from './places/donation.mjs';
import {groupResponse, isGroupPath} from './groups/handler.mjs';

const noStore = {'Cache-Control': 'no-store'};
let shared = null;

/** Per-isolate clients, rebuilt when the secrets change. */
function services(env) {
    const signature = [env.TDX_CLIENT_ID, env.TDX_CLIENT_SECRET, env.NODE_TDX_HOURLY_BUDGET,
        env.NODE_TDX_MINUTE_BUDGET, env.NODE_DISABLE_PUBLIC_WEATHER].join('\u0000');
    if (shared?.signature !== signature) {
        const transport = jsonTransport();
        const sources = publicSources({transport, memo: new Memo(), weatherDisabled: env.NODE_DISABLE_PUBLIC_WEATHER === '1'});
        shared = {signature, tdx: withSnapshot(tdxFromEnv(env, transport), timetables), ...sources,
            walk: withWalkSnapshot(sources.walk, timetables)};
    }
    return shared;
}

/** Same values as apps/web/_headers, which covers files served without the Worker. */
const securityHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000',
    'Permissions-Policy': 'geolocation=(self), camera=(self), microphone=(), payment=(), usb=()',
    'Content-Security-Policy': "object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
};

function secured(response) {
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);
    return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}

export const trafficConfigured = env => Boolean(env.TDX_CLIENT_ID && env.TDX_CLIENT_SECRET);

function json(body, status = 200, extra = {}) {
    return Response.json(body, {status, headers: {'Content-Type': 'application/json; charset=utf-8', ...noStore, 'X-Content-Type-Options': 'nosniff', ...extra}});
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (TRAFFIC_PATHS.has(url.pathname)) {
            if (request.method !== 'GET') return new Response(null, {status: 405, headers: {Allow: 'GET', ...noStore}});
            const configured = trafficConfigured(env);
            // 天氣不需要 TDX：station-status 沒有金鑰時仍回天氣，交通標成 not-configured。
            if (!configured && !KEYLESS_PATHS.has(url.pathname)) return json({error: 'traffic-not-configured'}, 503);
            try {
                const deps = services(env);
                const [status, body] = await trafficResponse(url, configured ? deps : {...deps, tdx: null});
                return json(body, status);
            } catch (error) {
                console.error('traffic evidence failed', error?.name);
                return json({error: 'traffic-unavailable'}, 502);
            }
        }
        if (url.pathname === PRICE_PATH) {
            const [status, body] = await priceResponse(request, env, url);
            return json(body, status);
        }
        if (url.pathname === FACTS_PATH) {
            const [status, body] = await factsResponse(request, env, url);
            return json(body, status);
        }
        if (url.pathname === DONATION_PATH) {
            const [status, body] = await donationResponse(request);
            return json(body, status);
        }
        if (isGroupPath(url.pathname)) {
            try {
                return await groupResponse(request, env, url);
            } catch (error) {
                console.error('group service failed', error?.message);
                return json({error: 'groups-unavailable'}, 502);
            }
        }
        if (AI_PATHS.has(url.pathname)) {
            const [status, body] = await aiResponse(request, env, url);
            return json(body, status);
        }
        if (isAccountPath(url.pathname)) {
            try {
                return await accountResponse(request, env, url);
            } catch (error) {
                console.error('account service failed', error?.message);
                return json({error: 'account-unavailable'}, 502);
            }
        }
        if (url.pathname.startsWith('/api/')) return json({error: 'not found'}, 404);

        const response = secured(await env.ASSETS.fetch(request));
        const appShell = url.pathname === '/' || url.pathname === '/index.html';
        if (!appShell || !response.ok || !trafficConfigured(env) ||
            !response.headers.get('content-type')?.includes('text/html')) return response;
        return new HTMLRewriter().on('body', {
            element(body) { body.setAttribute('data-planning', ''); }
        }).transform(response);
    }
};
