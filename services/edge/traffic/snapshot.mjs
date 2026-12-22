// Fixed official timetables shipped with the Worker, so planning does not spend the shared TDX quota (5 calls a minute).
// Built by services/planning/tools/snapshot_timetables.py. Live boards, bus arrivals and bikes still go to TDX.
export const SNAPSHOT_MAX_AGE = 14 * 86400000;
const VALID_MS = 3600000;
const TRA = /^\/api\/basic\/v3\/Rail\/TRA\/DailyTrainTimetable\/OD\/Inclusive\/\w+\/to\/\w+\/(\d{4}-\d{2}-\d{2})$/;
const THSR = /^\/api\/basic\/v2\/Rail\/THSR\/DailyTimetable\/TrainDate\/(\d{4}-\d{2}-\d{2})$/;
const SCHEDULE = /^\/api\/basic\/v2\/Bus\/Schedule\/City\/Taoyuan\?/;
const TRAVEL = /^\/api\/basic\/v2\/Bus\/S2STravelTime\/City\/Taoyuan\/(\w+)$/;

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
    return null;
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
