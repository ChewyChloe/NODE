// Scoped live observations. A partially observed itinerary remains SCHEDULED.
import {ProviderFailure} from './tdx-client.mjs';
import {RAIL} from './traffic.mjs';
import {SchemaError, clockSeconds, isInt, req, sourceEpoch, taipeiParts} from './time.mjs';

const MAX_AGE = 90000;

export function railStationObservations(payload, station, serviceDay, now) {
    const observations = [];
    const source = sourceEpoch(req(payload, 'SrcUpdateTime'));
    if (!(now - source >= 0 && now - source < MAX_AGE) || taipeiParts(source).date !== serviceDay) return observations;
    const rows = req(payload, 'StationLiveBoards');
    if (!Array.isArray(rows)) throw new SchemaError('live boards expected');
    for (const row of rows) {
        try {
            const updated = sourceEpoch(req(row, 'UpdateTime'));
            const status = req(row, 'RunningStatus');
            const delay = row.DelayTime;
            const departure = clockSeconds(req(row, 'ScheduleDepartureTime'));
            if (req(row, 'StationID') !== station || !(now - updated >= 0 && now - updated < MAX_AGE) ||
                ![0, 1, 2].includes(status) || (status === 1 && (!isInt(delay) || !(delay > 0 && delay <= 180)))) continue;
            const observed = Math.min(updated, source);
            observations.push({stationId: station, trainNo: String(req(row, 'TrainNo')), status,
                delayMinutes: status === 1 ? delay : 0, serviceDate: serviceDay, departureClockSeconds: departure,
                sourceUpdated: observed, validUntil: observed + MAX_AGE, provider: 'TDX TRA StationLiveBoard'});
        } catch (error) {
            if (!(error instanceof SchemaError || error instanceof TypeError)) throw error;
        }
    }
    return observations;
}

export function overlayRailStation(graph, observations, origin) {
    const selects = new Map();
    for (const row of observations) {
        const key = JSON.stringify([row.trainNo, row.departureClockSeconds]);
        if (!selects.has(key)) selects.set(key, []);
        selects.get(key).push(row);
    }
    let edges = [];
    const changed = new Map();
    for (let edge of graph.edges) {
        if (edge.mode === 'rail' && edge.from === origin && edge.provider === 'TDX TRA v3' && edge.serviceDate === graph.serviceDate) {
            const depart = taipeiParts(edge.depart);
            const candidates = selects.get(JSON.stringify([edge.providerId, depart.seconds])) ?? [];
            if (candidates.length === 1 && [1, 2].includes(candidates[0].status) && depart.date === graph.serviceDate) {
                const row = candidates[0];
                changed.set(edge.id, row);
                if (row.status === 2) edge = {...edge, status: 'cancelled'};
                else {
                    const offset = row.delayMinutes * 60000;
                    edge = {...edge, status: 'delayed', depart: edge.depart + offset, arrive: edge.arrive + offset,
                        evidenceStatus: 'ESTIMATED', validUntil: row.validUntil};
                }
            }
        }
        edges.push(edge);
    }
    // Edges for the same train boarding further down are not eligible as reliable alternatives.
    edges = edges.filter(edge => !(changed.has(edge.id) && edge.mode === 'rail' && edge.from !== origin));
    if (changed.size) {
        return {...graph, edges, guardianEvents: [...changed.values()],
            validUntil: Math.min(graph.validUntil, ...[...changed.values()].map(row => row.validUntil))};
    }
    return graph;
}

export async function applyRailLive(client, graph, stationId, origin, now) {
    let payload;
    let retrieved;
    let observed;
    try {
        [payload, retrieved] = await client.get(RAIL + 'StationLiveBoard/Station/' + stationId, 45);
        observed = railStationObservations(payload, stationId, graph.serviceDate, Math.max(now, retrieved));
    } catch (error) {
        if (error instanceof ProviderFailure) return [graph, error.status()];
        if (error instanceof SchemaError || error instanceof TypeError) return [graph, {status: 'unavailable', reason: 'schema'}];
        throw error;
    }
    const result = overlayRailStation(graph, observed, origin);
    const rows = Array.isArray(payload?.StationLiveBoards) ? payload.StationLiveBoards.length : 0;
    return [result, {status: 'sampled', http: 200, retrievedAt: retrieved, rows,
        freshObservations: observed.length, applied: (result.guardianEvents ?? []).length}];
}
