// Provider normalization. Scheduled rail evidence is isolated from real-time route feasibility.
import {ProviderFailure} from './tdx-client.mjs';
import {SchemaError, clockSeconds, dayStart, firstMax, firstMin, isInt, parseIso, req} from './time.mjs';
// Official timetables: cached 50 min and valid 60 min, so a cached answer always has at least 10 min left.
// Live changes never come from here; they come from the live board and ETA feeds.
const DAILY_TTL = 3000;
const SCHEDULE_VALID_MS = 3600000;

export const RAIL = '/api/basic/v3/Rail/TRA/';
export const BUS = '/api/basic/v2/Bus/';

const isFlag = value => value === 0 || value === 1 || value === false || value === true;

function sortedBySequence(rows) {
    if (!Array.isArray(rows)) throw new SchemaError('stop list expected');
    const keys = rows.map(row => req(row, 'StopSequence'));
    if (!keys.every(key => typeof key === 'number') && !keys.every(key => typeof key === 'string')) {
        throw new SchemaError('incomparable stop sequence');
    }
    return rows.map((row, index) => [keys[index], index, row])
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]))
        .map(item => item[2]);
}

/** Use only trains stopping in order at both requested stations. No arrival is called live. */
export function normalizeRail(payload, day, stations, origin, destination, retrieved, validUntil = retrieved + SCHEDULE_VALID_MS) {
    if (req(payload, 'TrainDate') !== day) throw new SchemaError('wrong service date');
    const rows = req(payload, 'TrainTimetables');
    if (!Array.isArray(rows)) throw new SchemaError('invalid rail response');
    const start = dayStart(day);
    const edges = [];
    let rejected = 0;
    const trains = new Set();
    for (const item of rows) {
        try {
            const info = req(item, 'TrainInfo');
            const train = String(req(info, 'TrainNo')).trim();
            if (!train || !isFlag(req(info, 'SuspendedFlag'))) throw new SchemaError('invalid train status');
            // Railway stop flag applies per stop and the train flag applies to the whole service.
            if (info.SuspendedFlag || trains.has(train)) continue;
            const stops = sortedBySequence(req(item, 'StopTimes'));
            if (!stops.length || new Set(stops.map(stop => stop.StopSequence)).size !== stops.length) {
                throw new SchemaError('ambiguous stop times');
            }
            let events = [];
            let previous = null;
            let offset = 0;
            stops.forEach((stop, index) => {
                if (!isFlag(req(stop, 'SuspendedFlag'))) throw new SchemaError('unknown stop status');
                const arrival = clockSeconds(stop.ArrivalTime || (index === 0 ? stop.DepartureTime : null));
                const departure = clockSeconds(stop.DepartureTime || (index === stops.length - 1 ? stop.ArrivalTime : null));
                if (previous !== null && arrival < previous) {
                    if (previous - arrival < 12 * 3600 || offset) throw new SchemaError('invalid stop order');
                    offset = 86400;
                }
                let departOffset;
                if (departure < arrival) {
                    if (arrival - departure < 12 * 3600 || offset) throw new SchemaError('invalid departure');
                    departOffset = 86400;
                } else departOffset = offset;
                const code = String(req(stop, 'StationID'));
                const station = Object.hasOwn(stations, code) ? stations[code] : undefined;
                if (station && !stop.SuspendedFlag) events.push([station, arrival + offset, departure + departOffset]);
                previous = departure;
                offset = departOffset;
            });
            const route = events.map(event => event[0]);
            if (!route.includes(origin) || !route.includes(destination) ||
                route.indexOf(origin) >= route.indexOf(destination)) continue;
            events = events.slice(route.indexOf(origin), route.indexOf(destination) + 1);
            trains.add(train);
            events.forEach(([first, , departure], i) => {
                for (const [last, arrival] of events.slice(i + 1)) {
                    if (first === last || arrival <= departure) continue;
                    edges.push({id: day + ':' + train, provider: 'TDX TRA v3', providerId: train,
                        from: first, to: last, mode: 'rail', depart: start + departure * 1000, arrive: start + arrival * 1000,
                        status: 'on-time', evidenceStatus: 'SCHEDULED', retrievedAt: retrieved, serviceDate: day,
                        validUntil, sourceUpdated: (payload.SrcUpdateTime || payload.UpdateTime) ?? null});
                }
            });
        } catch (error) {
            if (!(error instanceof SchemaError || error instanceof TypeError)) throw error;
            rejected += 1;
        }
    }
    const report = {status: edges.length ? 'verified-sample' : 'empty', http: 200, sampleCount: rows.length,
        acceptedTrains: trains.size, rejectedRows: rejected, retrievedAt: retrieved,
        fields: ['TrainDate', 'TrainInfo.TrainNo', 'TrainInfo.SuspendedFlag', 'StopTimes.StationID',
            'StopTimes.StopSequence', 'StopTimes.ArrivalTime', 'StopTimes.DepartureTime', 'StopTimes.SuspendedFlag']};
    return [report, edges];
}

export function thsrSchedule(payload, day) {
    if (!Array.isArray(payload) || payload.some(row => row === null || typeof row !== 'object' || Array.isArray(row) || row.TrainDate !== day)) {
        throw new SchemaError('invalid THSR service date');
    }
    return {TrainDate: day, TrainTimetables: payload.map(row => {
        const stops = req(row, 'StopTimes');
        if (!Array.isArray(stops) || stops.some(stop => stop === null || typeof stop !== 'object')) throw new SchemaError('invalid THSR stops');
        return {TrainInfo: {TrainNo: req(req(row, 'DailyTrainInfo'), 'TrainNo'), SuspendedFlag: 0},
            StopTimes: stops.map(stop => ({...stop, SuspendedFlag: 0}))};
    })};
}

export async function railEvidence(client, corridor, day, origin, destination) {
    const highSpeed = corridor.nodes.some(node => node.thsrId);
    const providerKey = highSpeed ? 'thsrId' : 'traId';
    const reverse = Object.fromEntries(corridor.nodes.filter(node => node.kind === 'rail').map(node => [node.id, node[providerKey] ?? null]));
    if (!reverse[origin] || !reverse[destination]) return [{status: 'missing-transfer'}, null];
    const first = reverse[origin];
    const last = reverse[destination];
    const path = highSpeed ? '/api/basic/v2/Rail/THSR/DailyTimetable/TrainDate/' + day
        : RAIL + `DailyTrainTimetable/OD/Inclusive/${first}/to/${last}/${day}`;
    let report;
    let edges;
    let retrieved;
    let validUntil;
    try {
        let payload;
        [payload, retrieved, validUntil] = await client.get(path, DAILY_TTL);
        validUntil ??= retrieved + SCHEDULE_VALID_MS;
        if (highSpeed) payload = thsrSchedule(payload, day);
        const stations = Object.fromEntries(Object.entries(reverse).filter(([, code]) => code).map(([id, code]) => [code, id]));
        [report, edges] = normalizeRail(payload, day, stations, origin, destination, retrieved, validUntil);
    } catch (error) {
        if (error instanceof ProviderFailure) return [error.status(), null];
        if (error instanceof SchemaError || error instanceof TypeError) return [{status: 'unavailable', reason: 'schema', http: 200}, null];
        throw error;
    }
    const provider = highSpeed ? 'TDX THSR v2' : 'TDX TRA v3';
    if (highSpeed) {
        for (const edge of edges) edge.provider = provider;
        report.fields = ['TrainDate', 'DailyTrainInfo.TrainNo', 'StopTimes.StationID', 'StopTimes.StopSequence', 'StopTimes.ArrivalTime', 'StopTimes.DepartureTime'];
    }
    const planned = {provider, source: 'scheduled', serviceDate: day, complete: true, coverage: {origin, destination},
        asOf: retrieved, validUntil, edges, places: []};
    // Empty/partial contract data does not establish that no service exists.
    return [report, edges.length ? planned : null];
}

/** Key stop sequences by route, subroute and direction. Stop names are never keys. */
export function busRouteSequences(payload) {
    if (!Array.isArray(payload)) throw new SchemaError('invalid bus response');
    const result = new Map();
    for (const route of payload) {
        const key = [req(route, 'RouteUID'), req(route, 'SubRouteUID'), req(route, 'Direction')];
        if (!key.slice(0, 2).every(value => typeof value === 'string' && value) || !isInt(key[2]) || ![0, 1].includes(key[2])) {
            throw new SchemaError('unknown bus route direction');
        }
        const stops = sortedBySequence(req(route, 'Stops'));
        const id = JSON.stringify(key);
        if (result.has(id) || !stops.length || new Set(stops.map(stop => stop.StopSequence)).size !== stops.length) {
            throw new SchemaError('ambiguous bus stop sequence');
        }
        if (stops.some(stop => !stop.StopUID || !isInt(stop.StopSequence))) throw new SchemaError('invalid bus stop');
        result.set(id, stops.map(stop => stop.StopUID));
    }
    return result;
}

const sameKey = (row, key) => key.every((value, index) => row?.[['RouteUID', 'SubRouteUID', 'Direction', 'StopUID'][index]] === value);
const inactivePlate = value => ['-', '-1', '0'].includes(value);

/** Accept at most one unambiguous, fresh vehicle pair for one confirmed stop sequence. */
export function busVehicleWindow(rows, [key, stopIds], boarding, alighting, now) {
    if (boarding === alighting || !stopIds.includes(boarding) || !stopIds.includes(alighting)) return null;
    const count = value => stopIds.filter(id => id === value).length;
    if (count(boarding) !== 1 || count(alighting) !== 1 || stopIds.indexOf(boarding) >= stopIds.indexOf(alighting)) return null;
    const matches = new Map();
    const ambiguous = new Set();
    for (const row of rows) {
        if (!sameKey(row, key)) continue;
        const identity = row.PlateNumb;
        const stop = row.StopUID;
        const seconds = row.EstimateTime;
        if (typeof identity !== 'string' || !identity.trim() || inactivePlate(identity.trim()) ||
            (stop !== boarding && stop !== alighting) || !isInt(seconds) || seconds < 0 || seconds > 3600 || row.StopStatus !== 0) continue;
        let timestamp;
        try {
            timestamp = parseIso(req(row, 'SrcUpdateTime'));
        } catch {
            continue;
        }
        if (timestamp === null) continue;
        if (!(now - timestamp >= 0 && now - timestamp <= 90000) || row.StopSequence !== stopIds.indexOf(stop) + 1) continue;
        if (!matches.has(identity)) matches.set(identity, new Map());
        if (matches.get(identity).has(stop)) ambiguous.add(identity);
        matches.get(identity).set(stop, [timestamp + seconds * 1000, timestamp]);
    }
    const windows = [];
    for (const [vehicle, stops] of matches) {
        if (ambiguous.has(vehicle) || !stops.has(boarding) || !stops.has(alighting)) continue;
        const [begin, a] = stops.get(boarding);
        const [end, b] = stops.get(alighting);
        if (now < begin && begin < end && Math.abs(a - b) <= 30000) {
            windows.push({depart: begin, arrive: end, evidenceStatus: 'ESTIMATED', validUntil: Math.min(a, b) + 90000});
        }
    }
    return windows.length === 1 ? windows[0] : null;
}

export function busFilter(params) {
    return new URLSearchParams({$filter: params}).toString();
}

/** Return stop-level estimates only. A boarding estimate is not a trip ETA. */
export async function boardingArrivals(client, transfer, now = () => Date.now()) {
    const routes = new Map();
    for (const route of transfer.routes) {
        const key = [route.routeId, route.subRouteId, route.direction, route.stops[0].id];
        routes.set(JSON.stringify(key), [key, route]);
    }
    const filters = [...routes.values()].map(([[r, s, d, stop]]) =>
        `(RouteUID eq '${r}' and SubRouteUID eq '${s}' and Direction eq ${d} and StopUID eq '${stop}')`);
    let rows;
    let retrieved;
    try {
        [rows, retrieved] = await client.get(BUS + 'EstimatedTimeOfArrival/City/Taoyuan?' + busFilter(filters.join(' or ')), 30);
    } catch (error) {
        if (error instanceof ProviderFailure) return error.status();
        throw error;
    }
    if (!Array.isArray(rows)) return {status: 'unavailable', reason: 'schema', http: 200};
    const checked = now();
    const arrivals = [];
    for (const [key, route] of routes.values()) {
        const candidates = rows
            .filter(row => row !== null && typeof row === 'object' && !Array.isArray(row) && sameKey(row, key))
            .filter(row => row.StopSequence === route.stops[0].sequence)
            .map(row => boardingStatus(row, checked));
        const result = {routeId: key[0], subRouteId: key[1], direction: key[2], stopId: key[3],
            status: 'UNKNOWN', reason: 'missing-stop-data'};
        const predictions = candidates.filter(row => row.status === 'ESTIMATED');
        if (predictions.length) Object.assign(result, firstMin(predictions, row => row.estimatedAt));
        else if (candidates.length) Object.assign(result, firstMax(candidates, row => row.sourceUpdated ?? 0));
        arrivals.push(result);
    }
    return {status: 'ok', provider: 'TDX Bus v2', retrievedAt: retrieved, sampleCount: rows.length, arrivals};
}

const STOP_FLAGS = {1: 'not-dispatched', 2: 'stop-skipped', 3: 'last-service-passed', 4: 'not-operating-today'};

/** Interpret a single N1 stop estimate without treating terminal flags as ETAs. */
export function boardingStatus(row, now) {
    let updated;
    try {
        updated = parseIso(req(row, 'SrcUpdateTime'));
    } catch {
        updated = null;
    }
    if (updated === null) return {status: 'UNKNOWN', reason: 'missing-source-time'};
    const evidence = {sourceUpdated: updated};
    if (!(now - updated >= 0 && now - updated < 90000)) return {...evidence, status: 'STALE', reason: 'outside-freshness-window'};
    const flag = row.StopStatus;
    if (!isInt(flag) || flag < 0 || flag > 4) return {...evidence, status: 'UNKNOWN', reason: 'unknown-provider-status'};
    if (flag) {
        if (flag === 1) {
            try {
                const next = parseIso(req(row, 'NextBusTime'));
                if (next !== null && next - now >= 0 && next - now <= 86400000) {
                    evidence.nextScheduledAt = next;
                    evidence.validUntil = updated + 90000;
                }
            } catch {
                // An unreadable next-bus time is simply omitted.
            }
        }
        return {...evidence, status: 'UNKNOWN', reason: STOP_FLAGS[flag]};
    }
    if (inactivePlate(String(row.PlateNumb ?? '').trim())) return {...evidence, status: 'UNKNOWN', reason: 'no-active-vehicle'};
    const seconds = row.EstimateTime;
    if (!isInt(seconds) || seconds < 0 || seconds > 3600) {
        const reason = !('EstimateTime' in row) ? 'missing-estimate-field' : seconds === null ? 'null-estimate' : 'invalid-estimate';
        return {...evidence, status: 'UNKNOWN', reason};
    }
    const at = updated + seconds * 1000;
    if (at < now && !(seconds === 0 && now - updated < 1000)) return {...evidence, status: 'UNKNOWN', reason: 'prediction-elapsed'};
    return {...evidence, status: 'ESTIMATED', reason: seconds === 0 ? 'due' : 'approaching',
        estimatedAt: at, validUntil: Math.min(updated + 90000, at + 1000)};
}
