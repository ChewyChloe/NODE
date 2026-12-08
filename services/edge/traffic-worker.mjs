const trafficPaths = new Set(['/api/corridors', '/api/corridor-evidence', '/api/boarding-arrivals']);
const noStore = {'Cache-Control': 'no-store'};

function unavailable(status) {
    return Response.json({error: 'traffic-unavailable'}, {status, headers: noStore});
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (trafficPaths.has(url.pathname)) {
            if (request.method !== 'GET') {
                return new Response(null, {status: 405, headers: {Allow: 'GET', ...noStore}});
            }
            if (!env.NODE_TRAFFIC_ORIGIN || !env.NODE_TRAFFIC_KEY) return unavailable(503);
            try {
                const origin = new URL(env.NODE_TRAFFIC_ORIGIN);
                if (origin.protocol !== 'https:' || origin.origin === url.origin) return unavailable(503);
                const response = await fetch(new URL(url.pathname + url.search, origin), {
                    headers: {'X-Node-Traffic-Key': env.NODE_TRAFFIC_KEY, Accept: 'application/json'},
                    redirect: 'error',
                    signal: AbortSignal.timeout(12000)
                });
                if (!response.headers.get('content-type')?.startsWith('application/json')) return unavailable(502);
                return new Response(response.body, {status: response.status, headers: {
                    'Content-Type': 'application/json; charset=utf-8', ...noStore
                }});
            } catch {
                return unavailable(502);
            }
        }

        const response = await env.ASSETS.fetch(request);
        const appShell = url.pathname === '/' || url.pathname === '/index.html';
        if (!appShell || !response.ok || !env.NODE_TRAFFIC_ORIGIN || !env.NODE_TRAFFIC_KEY ||
            !response.headers.get('content-type')?.includes('text/html')) return response;
        return new HTMLRewriter().on('body', {
            element(body) { body.setAttribute('data-planning', ''); }
        }).transform(response);
    }
};
