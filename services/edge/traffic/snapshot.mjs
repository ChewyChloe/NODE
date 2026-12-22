// Fixed official timetables shipped with the Worker, so planning does not spend the shared TDX quota (5 calls a minute).
// Built by services/planning/tools/snapshot_timetables.py. Live boards, bus arrivals and bikes still go to TDX.
export const SNAPSHOT_MAX_AGE = 14 * 86400000;
const VALID_MS = 3600000;
const TRA = /^\/api\/basic\/v3\/Rail\/TRA\/DailyTrainTimetable\/OD\/Inclusive\/\w+\/to\/\w+\/(\d{4}-\d{2}-\d{2})$/;
const THSR = /^\/api\/basic\/v2\/Rail\/THSR\/DailyTimetable\/TrainDate\/(\d{4}-\d{2}-\d{2})$/;
const SCHEDULE = /^\/api\/basic\/v2\/Bus\/Schedule\/City\/Taoyuan\?/;
const TRAVEL = /^\/api\/basic\/v2\/Bus\/S2STravelTime\/City\/Taoyuan\/(\w+)$/;

const TRA_FARE = /^\/api\/basic\/v3\/Rail\/TRA\/ODFare\/(\w+)\/to\/(\w+)\?/;
const THSR_FARE = /^\/api\/basic\/v2\/Rail\/THSR\/ODFare\/(\w+)\/to\/(\w+)\?/;
const BUS_FARE = /^\/api\/basic\/v2\/Bus\/RouteFare\/City\/Taoyuan\?/;

const stopTimes = stops => stops.map(([StopSequence, StationID, ArrivalTime, DepartureTime]) =>
    ({StopSequence, StationID, ArrivalTime, DepartureTime, SuspendedFlag: 0}));
const trainsOn = (book, day) => book?.days?.[day]?.map(index => book.trains[index]);

/** Provider-shaped payload for a fixed-timetable path, or null when the snapshot does not cover it. */
export function snapshotPayload(snapshot, path) {
    let match = TRA.exec(path);
    if (match) {
        const trains = trainsOn(snapshot.tra, match[1]);
        return trains?.length ? {TrainDate: match[1], SrcUpdateTime: snapshot.tra.sourceUpdated,
            TrainTimetables: trains.map(([TrainNo, stops]) => ({TrainInfo: {TrainNo, SuspendedFlag: 0}, StopTimes: stopTimes(stops)}))} : null;
    }
    match = THSR.exec(path);
    if (match) {
        const trains = trainsOn(snapshot.thsr, match[1]);
        return trains?.length ? trains.map(([TrainNo, stops]) => ({TrainDate: match[1], DailyTrainInfo: {TrainNo}, StopTimes: stopTimes(stops)})) : null;
    }
    if (SCHEDULE.test(path)) {
        const wanted = new Set(decodeURIComponent(path.replace(/\+/g, ' ')).match(/TAO\w+/g) ?? []);
        const rows = snapshot.bus.schedule.filter(row => wanted.has(row.RouteUID));
        return wanted.size && wanted.size === new Set(rows.map(row => row.RouteUID)).size ? rows : null;
    }
    match = TRAVEL.exec(path);
    if (match) {
        const rows = snapshot.bus.travel.filter(row => row.RouteUID === 'TAO' + match[1]);
        return rows.length ? rows : null;
    }
    match = TRA_FARE.exec(path);
    if (match) {
        const price = snapshot.fares?.tra[match[1] + '>' + match[2]];
        return price ? {ODFares: [{OriginStationID: match[1], DestinationStationID: match[2],
            Fares: [{FareClass: 1, TicketType: 1, Price: price}]}]} : null;
    }
    match = THSR_FARE.exec(path);
    if (match) return snapshot.fares?.thsr[match[1] + '>' + match[2]] ?? null;
    if (BUS_FARE.test(path)) {
        const id = /RouteID eq '(\w+)'/.exec(decodeURIComponent(path.replace(/\+/g, ' ')))?.[1];
        const rows = snapshot.fares?.bus.filter(row => row.RouteID === id);
        return rows?.length ? rows : null;
    }
    return null;
}

/** Fixed foot legs from the snapshot; anything else asks the live router (about one request a second). */
export function withWalkSnapshot(walk, snapshot, now = () => Date.now()) {
    const key = (a, b) => [a.lat, a.lon, b.lat, b.lon].join();
    const known = new Map((snapshot?.walks ?? []).map(row => [row.at.join(), row]));
    return async (a, b) => {
        const row = known.get(key(a, b));
        if (!row || !(now() - snapshot.fetchedAt >= 0 && now() - snapshot.fetchedAt < SNAPSHOT_MAX_AGE)) return walk(a, b);
        return {status: 'ok', mode: 'walk', from: a.id, to: b.id, seconds: row.seconds, meters: row.meters, geometry: row.geometry,
            source: 'FOSSGIS / OpenStreetMap', retrievedAt: snapshot.fetchedAt};
    };
}

/** Wraps a TDX client. get() resolves [payload, retrievedAt, validUntil?]; the third item marks a snapshot answer. */
export function withSnapshot(client, snapshot, now = () => Date.now()) {
    const usable = at => snapshot?.fetchedAt <= at && at - snapshot.fetchedAt < SNAPSHOT_MAX_AGE;
    return {
        async get(path, ttl) {
            const at = now();
            const payload = usable(at) ? snapshotPayload(snapshot, path) : null;
            return payload ? [payload, snapshot.fetchedAt, at + VALID_MS] : client.get(path, ttl);
        },
        health: () => ({...client.health(), timetableSnapshot: snapshot?.fetchedAt ?? null, timetableUsable: usable(now())})
    };
}
