// Read-only corridor evidence, served directly by the Worker.
import corridors from '../../planning/data/corridors.json' with {type: 'json'};
import busTransfer from '../../planning/data/taoyuan-transfer.json' with {type: 'json'};
import thsrTransfer from '../../planning/data/thsr-transfer.json' with {type: 'json'};
import bikeRoutes from '../../planning/data/bike-transfers.json' with {type: 'json'};
import busProfiles from '../../planning/data/bus-travel-profiles.json' with {type: 'json'};
import returnTransfer from '../../planning/data/return-transfer.json' with {type: 'json'};
import {bikeConnection} from './bike.mjs';
import {returnConnection} from './return-bus.mjs';
import {WALK_MAX_AGE, addObservedBusConnections, scheduledConnection} from './bus-planning.mjs';
import {applyRailLive} from './guardian.mjs';
import {railStatus} from './station-status.mjs';
import {taoyuanActivities} from './activities.mjs';
import {applyFares} from './fares.mjs';
import {boardingArrivals, railEvidence} from './traffic.mjs';
import {addDays, isServiceDay, taipeiParts} from './time.mjs';

export const TRAFFIC_PATHS = new Set(['/api/corridors', '/api/corridor-evidence', '/api/boarding-arrivals', '/api/station-status', '/api/activities']);
// 不需要 TDX 金鑰也能回應的路徑。
export const KEYLESS_PATHS = new Set(['/api/station-status', '/api/activities']);
// 首頁可查的車站（桃園第一階段）。
const STATUS_STATIONS = ['taoyuan', 'neili', 'zhongli'];
export const DATA = {corridors, busTransfer, thsrTransfer, bikeRoutes, busProfiles, returnTransfer};

async function currentTransferWalks(walk, transfer, station, now) {
    const places = new Map((transfer.stopPositions ?? []).map(node => [node.id, node]));
    const paths = [];
    for (const item of transfer.transfers) {
        let current = item.walk ?? {};
        const stop = places.get(item.boardingStop);
        if (stop && (current.from !== station.id || !(now - (current.retrievedAt ?? 0) >= 0 && now - (current.retrievedAt ?? 0) < WALK_MAX_AGE))) {
            current = await walk(station, stop);
        }
        paths.push({...item, walk: current});
    }
    return {...transfer, transfers: paths};
}

/** Routine hours are re-read from the official pages at least monthly. */
export const HOURS_MAX_AGE_DAYS = 30;

/** Published weekly hours give a conditional window. Exceptions remain unverified. */
export function scheduledVisits(evidence, day, venues, nodes, walks) {
    if (!evidence) return;
    const local = new Date(day + 'T00:00:00Z');
    const weekday = (local.getUTCDay() + 6) % 7; // Monday = 0
    for (const venue of venues) {
        const hours = venue.planningHours;
        if (!hours || hours.closedWeekdays?.includes(weekday) ||
            (hours.closedFirstMonday && weekday === 0 && local.getUTCDate() <= 7)) continue;
        const age = (local - new Date(hours.checked + 'T00:00:00Z')) / 86400000;
        if (!(age >= 0 && age <= HOURS_MAX_AGE_DAYS)) continue;
        const place = venue.id;
        const station = venue.station;
        const legs = walks.filter(row => row.status === 'ok' &&
            ((row.from === station && row.to === place) || (row.from === place && row.to === station)));
        const directions = new Set(legs.map(row => row.from + '>' + row.to));
        if (directions.size !== 2) continue;
        const at = clock => Date.parse(day + 'T' + clock + ':00+08:00');
        evidence.places.push({id: place, station, title: nodes[place].name,
            open: at(hours.opens), close: at(weekday >= 5 ? hours.weekendClose : hours.weekdayClose),
            openState: 'scheduled', minimumSeconds: 1800, desiredSeconds: 1800, outdoor: false,
            tags: ['文化'], setting: '室內', walkMeters: legs.reduce((sum, row) => sum + row.meters, 0), source: venue.source,
            price: Number.isInteger(venue.admission?.price) ? venue.admission.price : null,
            admission: venue.admission ? {label: venue.admission.label, note: venue.admission.note ?? null, source: venue.admission.source, checked: venue.admission.checked} : null});
        evidence.edges.push(...legs.map(row => Object.fromEntries(
            ['from', 'to', 'mode', 'seconds', 'meters', 'source', 'retrievedAt'].map(key => [key, row[key]]))));
    }
}

const param = (query, name, fallback) => {
    const value = query.get(name);
    return value === null || value === '' ? fallback : value;
};

/** Returns [status, body]. deps: {tdx, walk, weather, now}. */
export async function trafficResponse(url, deps, data = DATA) {
    const {tdx, walk, weather} = deps;
    const now = deps.now ?? (() => Date.now());
    const query = url.searchParams;
    if (url.pathname === '/api/corridors') {
        return [200, Object.fromEntries(Object.entries(data.corridors).map(([key, corridor]) =>
            [key, Object.fromEntries(['name', 'nodes', 'defaults', 'venues'].map(name => [name, corridor[name]]))]))];
    }
    if (url.pathname === '/api/boarding-arrivals') {
        const transfers = {'taipei-ncu': data.busTransfer, 'thsr-ncu': data.thsrTransfer};
        const key = param(query, 'id', '');
        if (!Object.hasOwn(transfers, key)) return [404, {error: 'unknown corridor'}];
        return [200, await boardingArrivals(tdx, transfers[key], now)];
    }
    if (url.pathname === '/api/station-status') {
        const id = param(query, 'station', 'taoyuan');
        const node = STATUS_STATIONS.includes(id) ? data.corridors['taipei-ncu'].nodes.find(row => row.id === id) : null;
        if (!node?.traId) return [404, {error: 'unknown station'}];
        const [rail, conditions] = await Promise.all([tdx ? railStatus(tdx, node.traId, now()) : {status: 'not-configured'}, weather(node)]);
        return [200, {station: id, name: node.name, rail, weather: conditions}];
    }
    if (url.pathname === '/api/activities') {
        if (param(query, 'city', 'Taoyuan') !== 'Taoyuan') return [404, {error: 'unknown city'}];
        return taoyuanActivities(tdx, now(), deps.culture);
    }
    if (url.pathname !== '/api/corridor-evidence') return [404, {error: 'not found'}];

    const corridorId = param(query, 'id', '');
    if (!Object.hasOwn(data.corridors, corridorId)) return [404, {error: 'unknown corridor'}];
    const corridor = data.corridors[corridorId];
    const today = taipeiParts(now()).date;
    const day = param(query, 'date', today);
    if (!isServiceDay(day)) return [400, {error: 'invalid date'}];
    const nodes = Object.fromEntries(corridor.nodes.map(node => [node.id, node]));
    const overview = param(query, 'overview', '') === '1';
    const origin = param(query, 'origin', corridor.defaults.origin);
    const destination = param(query, 'destination', corridor.defaults.destination);
    if (!Object.hasOwn(nodes, origin) || !Object.hasOwn(nodes, destination) || origin === destination) {
        return [400, {error: 'invalid corridor stations'}];
    }
    const returning = origin === 'ncu' ? data.returnTransfer?.[corridorId] : null;
    let timetable;
    let scheduled;
    if (!(today <= day && day <= addDays(today, 28))) [timetable, scheduled] = [{status: 'outside-date-window'}, null];
    else if (overview) [timetable, scheduled] = [{status: 'not-requested'}, null];
    else {
        // Show the rail section even when the final connection is not evidenced.
        const first = returning?.station ?? origin;
        const last = nodes[destination].kind === 'rail' ? destination : (corridor.railTransfer ?? 'zhongli');
        [timetable, scheduled] = first !== last ? await railEvidence(tdx, corridor, day, first, last) : [{status: 'missing-transfer'}, null];
    }
    let usable = scheduled && scheduled.coverage.destination === destination ? scheduled : null;
    let transfer = corridorId === 'thsr-ncu' ? data.thsrTransfer : data.busTransfer;
    let busSchedule = {status: 'not-requested'};
    if (timetable.status === 'missing-transfer' && destination === 'ncu') {
        const checked = now();
        scheduled = {source: 'scheduled', provider: 'TDX Bus v2', coverage: {origin, destination: origin},
            serviceDate: day, asOf: checked, validUntil: checked + 3600000, edges: [], places: [], complete: true};
    }
    if (scheduled && !usable && destination === 'ncu') {
        transfer = await currentTransferWalks(walk, transfer, nodes[scheduled.coverage.destination], now());
        [usable, busSchedule] = await scheduledConnection(tdx, transfer, data.busProfiles, scheduled, day, now());
    }
    if (returning && nodes[destination].kind === 'rail' && !overview) {
        const checked = now();
        const rail = destination === returning.station ? {source: 'scheduled', coverage: {origin: destination, destination}, serviceDate: day,
            asOf: checked, validUntil: checked + 3600000, edges: [], places: [], complete: true} : scheduled;
        usable = null;
        if (rail && timetable.status !== 'outside-date-window') {
            [usable, busSchedule] = await returnConnection(tdx, walk, returning, nodes[returning.station], rail, day);
            transfer = {...transfer, routes: returning.routes};
        }
    }
    const walks = [];
    for (const [a, b] of corridor.walkPairs) walks.push(await walk(nodes[a], nodes[b]));
    scheduledVisits(usable, day, corridor.venues, nodes, walks);
    let fares = {status: 'not-requested'};
    if (usable) [usable, fares] = await applyFares(tdx, usable, corridor, transfer);
    const guardianWanted = param(query, 'guardian', '') === '1' && day === today;
    let guardian = {status: 'not-requested'};
    if (usable && guardianWanted && nodes[origin].traId) {
        [usable, guardian] = await applyRailLive(tdx, usable, nodes[origin].traId, origin, now());
    }
    let liveBus = {status: 'not-requested'};
    if (usable && guardianWanted && destination === 'ncu') {
        [usable, liveBus] = await addObservedBusConnections(tdx, usable, transfer, now());
    }
    const conditions = {...await weather(nodes[corridor.defaults.weather]), station: corridor.defaults.weather};
    let bike = {status: 'not-requested'};
    if (usable && day === today && param(query, 'bike', '') === '1' && destination === 'ncu' && Object.hasOwn(data.bikeRoutes, corridorId)) {
        [usable, bike] = await bikeConnection(tdx, usable, data.bikeRoutes[corridorId], conditions, now());
    }
    return [200, {
        transit: {status: timetable.reason ?? timetable.status, readyForPlanning: false, readyForScheduledPlanning: Boolean(usable),
            feeds: {timetable, busSchedule, guardian, liveBus, bike, fares}, health: tdx.health()},
        busTransfer: transfer,
        railSection: !timetable.acceptedTrains ? null : {coverage: scheduled.coverage, trains: timetable.acceptedTrains},
        walks,
        weather: conditions,
        venues: corridor.venues,
        planning: usable || {source: 'unavailable', complete: false, edges: [], places: []}
    }];
}
