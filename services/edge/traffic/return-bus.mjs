// Campus to station: official departures at the route's first stop plus official adjacent-stop run times.
import {ProviderFailure} from './tdx-client.mjs';
import {BUS, busFilter} from './traffic.mjs';
import {HOLIDAYS, TRANSPORT_MARGIN_SECONDS, runSeconds} from './bus-planning.mjs';
import {SchemaError, WEEKDAY_NAMES, clockSeconds, dayStart, req, taipeiParts} from './time.mjs';

// The bus arrival is an estimate, so five minutes are kept between it and the next train.
export const TRANSFER_BUFFER_SECONDS = 300;

/** Stop order comes from the travel-time chain itself: each segment must start where the last one ended. */
export function stopChain(model, first, last) {
    const times = req(model, 'TravelTimes');
    const segments = req(times[0] ?? {}, 'S2STimes');
    const chain = [first];
    for (const row of segments) {
        if (req(row, 'FromStopID') !== chain.at(-1)) throw new SchemaError('broken stop chain');
        chain.push(req(row, 'ToStopID'));
        if (chain.at(-1) === last) return chain;
    }
    throw new SchemaError('stop chain does not reach the station');
}

export function buildReturnEdges(config, schedule, travel, walks, day, retrieved, validUntil) {
    if (HOLIDAYS.has(day)) return [[], ['holiday-schedule-unconfirmed']];
    const startMs = dayStart(day);
    const weekday = WEEKDAY_NAMES[taipeiParts(startMs).weekday];
    const same = (row, route) => row.RouteUID === route.routeId && row.SubRouteUID === route.subRouteId && row.Direction === route.direction;
    const edges = [];
    const reasons = [];
    for (const route of config.routes) {
        const plans = schedule.filter(row => same(row, route));
        const models = travel.filter(row => same(row, route));
        const foot = walks.get(route.alight.id);
        if (plans.length !== 1 || models.length !== 1) { reasons.push(route.name + ':schedule-or-travel-time-missing'); continue; }
        if (foot?.status !== 'ok') { reasons.push(route.name + ':transfer-walk-missing'); continue; }
        try {
            const chain = stopChain(models[0], route.first.stopId, route.alight.stopId);
            const boardAt = chain.indexOf(route.board.stopId);
            if (boardAt < 0) throw new SchemaError('campus stop not on route');
            const alightId = 'bus:' + route.alight.id;
            const found = [];
            for (const item of req(plans[0], 'Timetables')) {
                if (req(item, 'ServiceDay')[weekday] !== 1) continue;
                const times = req(item, 'StopTimes').filter(stop => stop.StopUID === route.first.id);
                if (times.length !== 1) continue;
                let cursor = startMs + clockSeconds(req(times[0], 'DepartureTime')) * 1000;
                let depart = boardAt === 0 ? cursor : null;
                for (let i = 0; i + 1 < chain.length; i++) {
                    const seconds = runSeconds(models[0].TravelTimes, chain[i], chain[i + 1], cursor);
                    if (seconds === null) { cursor = null; break; }
                    cursor += seconds * 1000;
                    if (i + 1 === boardAt) depart = cursor;
                }
                if (cursor === null || depart === null) continue;
                found.push({id: [route.routeId, route.direction, day, req(item, 'TripID')].join(':'),
                    from: 'ncu', to: alightId, mode: 'bus', status: 'on-time', provider: 'TDX Bus v2', providerId: route.name,
                    fromLabel: route.board.name, toLabel: route.alight.name, depart, arrive: cursor,
                    evidenceStatus: 'ESTIMATED', departureEstimated: boardAt > 0, retrievedAt: retrieved,
                    sourceUpdated: plans[0].UpdateTime ?? null, travelSourceUpdated: models[0].UpdateTime ?? null, validUntil});
            }
            if (!found.length) { reasons.push(route.name + ':no-matching-service-window'); continue; }
            if (!edges.some(edge => edge.mode === 'walk' && edge.from === alightId)) {
                edges.push({from: alightId, to: config.station, mode: 'walk', seconds: foot.seconds + TRANSFER_BUFFER_SECONDS,
                    bufferSeconds: TRANSFER_BUFFER_SECONDS, meters: foot.meters, fromLabel: route.alight.name,
                    provider: foot.source, retrievedAt: foot.retrievedAt});
            }
            edges.push(...found);
        } catch (error) {
            if (!(error instanceof SchemaError || error instanceof TypeError)) throw error;
            reasons.push(route.name + ':invalid-schedule-or-identifiers');
        }
    }
    return [edges, reasons];
}

/** Adds campus buses in front of `rail` (which starts at the transfer station). Returns [plan, report]. */
export async function returnConnection(client, walk, config, station, rail, day) {
    try {
        const ids = config.routes.map(route => route.routeId);
        const [schedule, retrieved, until] = await client.get(
            BUS + 'Schedule/City/Taoyuan?' + busFilter(ids.map(id => `RouteUID eq '${id}'`).join(' or ')), 3000);
        const travel = [];
        for (const id of ids) {
            const [rows] = await client.get(BUS + 'S2STravelTime/City/Taoyuan/' + id.replace(/^TAO/, ''), 3600);
            if (!Array.isArray(rows)) throw new SchemaError('invalid travel times');
            travel.push(...rows);
        }
        if (!Array.isArray(schedule)) throw new SchemaError('invalid bus schedule');
        const walks = new Map();
        for (const {alight} of config.routes) if (!walks.has(alight.id)) walks.set(alight.id, await walk(alight, station));
        const validUntil = until ?? retrieved + 3600000;
        const [edges, reasons] = buildReturnEdges(config, schedule, travel, walks, day, retrieved, validUntil);
        const buses = edges.filter(edge => edge.mode === 'bus');
        if (!buses.length) return [null, {status: 'incomplete', reasons}];
        return [{...rail, coverage: {...rail.coverage, origin: 'ncu'},
            provider: rail.edges.length ? rail.provider + ' + TDX Bus v2' : 'TDX Bus v2',
            asOf: Math.max(rail.asOf, retrieved), validUntil: Math.min(rail.validUntil, validUntil),
            edges: [...edges, ...rail.edges], transportMarginSeconds: TRANSPORT_MARGIN_SECONDS, estimatedTransfer: true,
            estimatedBoarding: buses.some(edge => edge.departureEstimated), recheckBefore: 'departure-and-transfer'},
        {status: 'verified-inputs', edges: buses.length, reasons}];
    } catch (error) {
        if (error instanceof ProviderFailure) return [null, error.status()];
        if (error instanceof SchemaError || error instanceof TypeError) return [null, {status: 'unavailable', reason: 'schema'}];
        throw error;
    }
}
