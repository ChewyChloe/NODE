// YouBike availability is a current observation, never a future reservation.
import {ProviderFailure} from './tdx-client.mjs';
import {busFilter} from './traffic.mjs';
import {SchemaError, isInt, req, sourceEpoch} from './time.mjs';

const MAX_AGE = 180000;
const ROUTE_MAX_AGE = 90 * 86400000; // roads rarely change; the docks themselves are checked live

export function bikeEdges(route, rows, now) {
    const {pickup, dropoff} = route;
    const docks = [];
    for (const [dock, key] of [[pickup, 'AvailableRentBikes'], [dropoff, 'AvailableReturnBikes']]) {
        const matches = rows.filter(row => row?.StationUID === dock.id);
        if (matches.length !== 1) return [[], 'missing-dock', null];
        const entry = matches[0];
        const updated = sourceEpoch(req(entry, 'SrcUpdateTime'));
        if (!(now - updated >= 0 && now - updated < MAX_AGE)) return [[], 'stale', null];
        if (entry.ServiceStatus !== 1 || !isInt(entry[key]) || entry[key] <= 0) {
            return [[], dock === pickup ? 'no-bikes' : 'no-return-spaces', null];
        }
        docks.push(updated + MAX_AGE);
    }
    const {first, last} = route;
    if ([route, first, last].some(item => !(now - req(item, 'retrievedAt') >= 0 && now - item.retrievedAt < ROUTE_MAX_AGE))) {
        return [[], 'route-stale', null];
    }
    const end = Math.min(...docks);
    return [[{...first, toLabel: pickup.name},
        {mode: 'bike', from: pickup.id, to: dropoff.id, fromLabel: pickup.name, toLabel: dropoff.name,
            seconds: route.seconds, meters: route.meters, provider: 'TDX Bike + ' + route.source,
            evidenceStatus: 'ESTIMATED', validUntil: end, conditional: true},
        {...last, fromLabel: dropoff.name}], 'conditional', end];
}

export async function bikeConnection(client, graph, route, weather, now) {
    if (weather.status !== 'ok' || weather.precipitation !== 0 || ![0, 1, 2, 3].includes(weather.weatherCode)) {
        return [graph, {status: 'weather-unknown-or-unsuitable'}];
    }
    const query = busFilter([route.pickup.id, route.dropoff.id].map(item => `StationUID eq '${item}'`).join(' or '));
    let edges;
    let status;
    let expiry;
    let retrieved;
    try {
        let rows;
        [rows, retrieved] = await client.get('/api/basic/v2/Bike/Availability/City/Taoyuan?' + query, 45);
        if (!Array.isArray(rows)) throw new SchemaError('availability list expected');
        [edges, status, expiry] = bikeEdges(route, rows, Math.max(now, retrieved));
    } catch (error) {
        if (error instanceof ProviderFailure) return [graph, error.status()];
        if (error instanceof SchemaError || error instanceof TypeError) return [graph, {status: 'unavailable', reason: 'schema'}];
        throw error;
    }
    if (!edges.length) return [graph, {status}];
    return [{...graph, edges: [...graph.edges, ...edges]}, {status, validUntil: expiry, retrievedAt: retrieved}];
}
