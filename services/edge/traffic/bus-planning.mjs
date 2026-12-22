// Conservative scheduled bus legs from official departures and adjacent-stop estimates.
import {ProviderFailure} from './tdx-client.mjs';
import {BUS, busFilter, busVehicleWindow} from './traffic.mjs';
import {SchemaError, WEEKDAY_NAMES, clockSeconds, dayStart, isInt, req, taipeiParts} from './time.mjs';
import holidays from '../../planning/data/holidays.json' with {type: 'json'};

export const HOLIDAYS = new Set(holidays.weekdaysOff);
// Official timetables: cached 50 min and valid 60 min, so a cached answer always has at least 10 min left.
// Live changes never come from here; they come from the live board and ETA feeds.
const DAILY_TTL = 3000;
const SCHEDULE_VALID_MS = 3600000;

export const TRANSPORT_MARGIN_SECONDS = 300;
export const TRAVEL_MAX_AGE = 86400000;
export const WALK_MAX_AGE = 15 * 86400000; // fixed foot legs; outlives the 14-day timetable snapshot

const identity = row => JSON.stringify([req(row, 'RouteUID'), req(row, 'SubRouteUID'), req(row, 'Direction')]);
const fresh = (now, stamp, limit) => now - stamp >= 0 && now - stamp < limit;

export function runSeconds(entries, fromId, toId, departure) {
    const {weekday, hour} = taipeiParts(departure);
    const matches = [];
    for (const group of entries) {
        if ((req(group, 'Weekday') !== weekday && group.Weekday !== 99) ||
            !(req(group, 'StartHour') <= hour && hour <= req(group, 'EndHour'))) continue;
        const specific = group.Weekday === weekday;
        const segments = req(group, 'S2STimes')
            .filter(row => {
                const pair = [req(row, 'FromStopID'), req(row, 'ToStopID')];
                return pair[0] === fromId && pair[1] === toId;
            })
            .map(row => row.RunTime);
        if (segments.length === 1 && isInt(segments[0]) && segments[0] > 0 && segments[0] <= 3600) matches.push([specific, segments[0]]);
    }
    if (!matches.length) return null;
    const priority = matches.some(([specific]) => specific);
    const values = new Set(matches.filter(([specific]) => specific === priority).map(([, value]) => value));
    return values.size === 1 ? [...values][0] : null;
}

/** The supplied route snapshot preserves provider StopID independently of StopUID. */
export function buildBusEdges(transfer, schedule, profile, serviceDay, retrieved, now, validUntil = retrieved + SCHEDULE_VALID_MS) {
    // The provider's service days name weekdays only, so a weekday that is a national holiday has no confirmed timetable.
    if (HOLIDAYS.has(serviceDay)) return [[], ['holiday-schedule-unconfirmed']];
    const startMs = dayStart(serviceDay);
    const weekday = WEEKDAY_NAMES[taipeiParts(startMs).weekday];
    const routes = new Map(transfer.routes.map(route => [JSON.stringify([route.routeId, route.subRouteId, route.direction]), route]));
    const travel = new Map();
    for (const row of profile) {
        const key = identity(row);
        travel.set(key, travel.has(key) ? null : row);
    }
    const walks = new Map(transfer.transfers.map(item => [item.boardingStop, item.walk ?? {}]));
    const edges = [];
    const reasons = [];
    for (const row of schedule) {
        try {
            const key = identity(row);
            const selected = routes.get(key);
            if (!selected) continue;
            const model = travel.get(key);
            if (!model || !(model.validUntil > now || fresh(now, req(model, 'retrievedAt'), TRAVEL_MAX_AGE))) {
                reasons.push(selected.name + ':travel-time-stale-or-missing');
                continue;
            }
            const stops = selected.stops;
            const boarding = stops[0];
            const destination = 'campusStop' in selected ? selected.campusStop : transfer.campusStop;
            const indexes = stops.map((stop, i) => (stop.id === destination ? i : -1)).filter(i => i >= 0);
            if (indexes.length !== 1 || indexes[0] === 0) continue;
            const pairs = stops.slice(0, indexes[0]).map((stop, i) => [stop, stops[i + 1]]);
            const foot = walks.get(boarding.id) ?? {};
            if (foot.status !== 'ok' || foot.to !== boarding.id || !fresh(now, foot.retrievedAt ?? 0, WALK_MAX_AGE) ||
                !isInt(foot.seconds) || foot.seconds <= 0 || !isInt(foot.meters) || foot.meters <= 0) {
                reasons.push(selected.name + ':transfer-walk-missing');
                continue;
            }
            const boardId = 'bus:' + boarding.id;
            const routeEdges = [];
            const parsedKey = JSON.parse(key);
            for (const item of req(row, 'Timetables')) {
                const service = req(item, 'ServiceDay');
                if (service === null || typeof service !== 'object') throw new TypeError('service days expected');
                if (service[weekday] !== 1) continue;
                const times = req(item, 'StopTimes').filter(stop => req(stop, 'StopUID') === boarding.id &&
                    req(stop, 'StopSequence') === boarding.sequence);
                if (times.length !== 1) continue;
                const departure = startMs + clockSeconds(req(times[0], 'DepartureTime')) * 1000;
                let cursor = departure;
                let complete = true;
                for (const [left, right] of pairs) {
                    const seconds = runSeconds(req(model, 'TravelTimes'), left.providerStopId, right.providerStopId, cursor);
                    if (seconds === null) {
                        complete = false;
                        break;
                    }
                    cursor += seconds * 1000;
                }
                if (!complete) continue;
                const trip = req(item, 'TripID');
                if (typeof trip !== 'string' || typeof parsedKey[0] !== 'string') throw new TypeError('identifier text expected');
                routeEdges.push({
                    id: [parsedKey[0], String(parsedKey[2]), serviceDay, trip].join(':'),
                    from: boardId, to: 'ncu', mode: 'bus', status: 'on-time', provider: 'TDX Bus v2',
                    providerId: selected.name, fromLabel: boarding.name, toLabel: stops[indexes[0]].name, depart: departure, arrive: cursor,
                    evidenceStatus: 'ESTIMATED', retrievedAt: retrieved,
                    sourceUpdated: row.UpdateTime ?? null, travelSourceUpdated: model.UpdateTime ?? null,
                    validUntil: Math.min(validUntil, model.validUntil ?? model.retrievedAt + TRAVEL_MAX_AGE, foot.retrievedAt + WALK_MAX_AGE)
                });
            }
            if (routeEdges.length) {
                const walking = {from: foot.from, to: boardId, mode: 'walk', seconds: foot.seconds, meters: foot.meters,
                    toLabel: boarding.name, provider: foot.source ?? null, retrievedAt: foot.retrievedAt};
                if (!edges.some(edge => edge.mode === 'walk' && edge.to === boardId)) edges.push(walking);
                edges.push(...routeEdges);
            } else reasons.push(selected.name + ':no-matching-service-window');
        } catch (error) {
            if (!(error instanceof SchemaError || error instanceof TypeError)) throw error;
            reasons.push('invalid-schedule-or-identifiers');
        }
    }
    return [edges, reasons];
}

export async function scheduledConnection(client, transfer, profiles, rail, day, now) {
    const codes = [...new Set(transfer.routes.map(route => route.routeId))].sort();
    const path = BUS + 'Schedule/City/Taoyuan?' + busFilter(codes.map(code => `RouteUID eq '${code}'`).join(' or '));
    let edges;
    let reasons;
    let retrieved;
    try {
        const freshProfiles = profiles.filter(row => codes.includes(req(row, 'RouteUID')) && fresh(now, req(row, 'retrievedAt'), TRAVEL_MAX_AGE));
        const freshCodes = new Set(freshProfiles.map(row => row.RouteUID));
        const byRoute = new Map(transfer.routes.map(route => [route.routeId, route]));
        for (const route of byRoute.values()) {
            const code = route.routeId;
            if (freshCodes.has(code)) continue;
            const routeId = profiles.find(row => row.RouteUID === code)?.RouteID ?? route.name;
            const [updates, checked, usableUntil] = await client.get(BUS + 'S2STravelTime/City/Taoyuan/' + routeId, 3600);
            if (!Array.isArray(updates)) throw new SchemaError('invalid travel profiles');
            freshProfiles.push(...updates.filter(row => row?.RouteUID === code).map(row => ({...row, retrievedAt: checked, ...(usableUntil ? {validUntil: usableUntil} : {})})));
        }
        let rows;
        let validUntil;
        [rows, retrieved, validUntil] = await client.get(path, DAILY_TTL);
        if (!Array.isArray(rows)) throw new SchemaError('invalid bus schedule');
        [edges, reasons] = buildBusEdges(transfer, rows, freshProfiles, day, retrieved, Math.max(now, retrieved), validUntil);
    } catch (error) {
        if (error instanceof ProviderFailure) return [null, error.status()];
        if (error instanceof SchemaError || error instanceof TypeError) return [null, {status: 'unavailable', reason: 'schema'}];
        throw error;
    }
    const buses = edges.filter(edge => edge.mode === 'bus');
    if (!buses.length) return [null, {status: 'incomplete', reasons}];
    return [{...rail, coverage: {...rail.coverage, destination: 'ncu'},
        provider: rail.provider + ' + TDX Bus v2',
        asOf: Math.max(rail.asOf, retrieved),
        validUntil: Math.min(rail.validUntil, ...buses.map(edge => edge.validUntil)),
        edges: [...rail.edges, ...edges],
        transportMarginSeconds: TRANSPORT_MARGIN_SECONDS, estimatedTransfer: true,
        recheckBefore: 'departure-and-transfer'},
    {status: 'verified-inputs', edges: buses.length, reasons}];
}

/** Offer matched bus observations alongside scheduled legs with a verified boarding walk. */
export async function addObservedBusConnections(client, graph, transfer, now) {
    const known = [];
    const filters = [];
    for (const route of transfer.routes) {
        const boarding = route.stops[0];
        const alightingId = 'campusStop' in route ? route.campusStop : transfer.campusStop;
        const stopIds = route.stops.map(stop => stop.id);
        if (!alightingId || !stopIds.includes(alightingId)) continue;
        const boardNode = 'bus:' + boarding.id;
        if (!graph.edges.some(edge => edge.mode === 'walk' && edge.to === boardNode)) continue;
        const key = [route.routeId, route.subRouteId, route.direction];
        const alighting = route.stops.find(stop => stop.id === alightingId);
        known.push([route, key, stopIds, boarding, alighting]);
        filters.push(`(RouteUID eq '${key[0]}' and SubRouteUID eq '${key[1]}' and Direction eq ${key[2]} ` +
            `and (StopUID eq '${boarding.id}' or StopUID eq '${alightingId}'))`);
    }
    if (!filters.length) return [graph, {status: 'missing-transfer-walk'}];
    let rows;
    let retrieved;
    try {
        [rows, retrieved] = await client.get(BUS + 'EstimatedTimeOfArrival/City/Taoyuan?' + busFilter(filters.join(' or ')), 30);
    } catch (error) {
        if (error instanceof ProviderFailure) return [graph, error.status()];
        throw error;
    }
    if (!Array.isArray(rows) || !rows.every(row => row !== null && typeof row === 'object' && !Array.isArray(row))) {
        return [graph, {status: 'unavailable', reason: 'schema'}];
    }
    const edges = [];
    for (const [route, key, stopIds, boarding, alighting] of known) {
        const window = busVehicleWindow(rows, [key, stopIds], boarding.id, alighting.id, Math.max(now, retrieved));
        if (window === null) continue;
        edges.push({...window, id: `observed:${key[0]}:${key[1]}:${key[2]}:${window.depart}`,
            from: 'bus:' + boarding.id, to: 'ncu', mode: 'bus', status: 'on-time',
            provider: 'TDX Bus N1', providerId: route.name, retrievedAt: retrieved,
            fromLabel: boarding.name, toLabel: alighting.name});
    }
    const receipt = {status: 'sampled', rows: rows.length, matchedConnections: edges.length, retrievedAt: retrieved};
    if (!edges.length) return [graph, receipt];
    return [{...graph, edges: [...graph.edges, ...edges],
        validUntil: Math.min(graph.validUntil, ...edges.map(edge => edge.validUntil))}, receipt];
}
