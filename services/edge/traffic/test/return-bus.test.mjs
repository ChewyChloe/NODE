import assert from 'node:assert/strict';
import test from 'node:test';
import {buildReturnEdges, stopChain} from '../return-bus.mjs';
import {DATA} from '../handler.mjs';

const DAY = '2026-12-23';
const at = clock => Date.parse(DAY + 'T' + clock + '+08:00');
const id = {RouteUID: 'TAO3220', SubRouteUID: 'TAO3220', Direction: 0};
const config = {station: 'zhongli', routes: [DATA.returnTransfer['taipei-ncu'].routes.find(row => row.name === '132')]};
const travel = [{...id, TravelTimes: [{Weekday: 99, StartHour: 0, EndHour: 23, S2STimes: [
    {FromStopID: '2548', ToStopID: '270', RunTime: 1200}, {FromStopID: '270', ToStopID: '64880', RunTime: 1500}, {FromStopID: '64880', ToStopID: '2549', RunTime: 120}]}]}];
const schedule = [{...id, Timetables: [{TripID: 't1', ServiceDay: {Wednesday: 1, Saturday: 0}, StopTimes: [{StopUID: 'TAO2548', StopSequence: 1, DepartureTime: '17:00'}]}]}];
const walks = new Map([['TAO2549', {status: 'ok', seconds: 400, meters: 480, source: 'test', retrievedAt: 1}]]);
const build = (over = {}) => buildReturnEdges(config, over.schedule ?? schedule, over.travel ?? travel, over.walks ?? walks, over.day ?? DAY, 1, 2);

test('a loop bus is boarded at the campus stop, with the estimated passing time marked', () => {
    const [edges, reasons] = build();
    assert.deepEqual(reasons, []);
    const bus = edges.find(edge => edge.mode === 'bus');
    assert.equal(bus.from, 'ncu');
    assert.equal(bus.depart, at('17:20:00'));
    assert.equal(bus.arrive, at('17:47:00'));
    assert.equal(bus.departureEstimated, true);
    const walk = edges.find(edge => edge.mode === 'walk');
    assert.deepEqual([walk.from, walk.to, walk.seconds, walk.bufferSeconds], ['bus:TAO2549', 'zhongli', 700, 300]);
});

test('missing segments, walks, service days and national holidays give no bus', () => {
    assert.throws(() => stopChain({TravelTimes: [{S2STimes: [{FromStopID: '9', ToStopID: '270'}]}]}, '2548', '2549'));
    assert.equal(build({walks: new Map()})[0].length, 0);
    assert.equal(build({travel: []})[0].length, 0);
    assert.equal(build({day: '2026-12-26'})[0].length, 0);
    assert.deepEqual(build({day: '2026-12-25'}), [[], ['holiday-schedule-unconfirmed']]);
});
