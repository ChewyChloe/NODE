// Ports of services/planning/test_traffic.py plus Worker-only behaviour.
import assert from 'node:assert/strict';
import test from 'node:test';
import {HttpError, NetworkError, ProviderFailure, TDXClient, retryDelay} from '../tdx-client.mjs';
import {boardingArrivals, boardingStatus, busRouteSequences, busVehicleWindow, normalizeRail, railEvidence} from '../traffic.mjs';
import {addObservedBusConnections, buildBusEdges} from '../bus-planning.mjs';
import {overlayRailStation, railStationObservations} from '../guardian.mjs';
import {bikeEdges} from '../bike.mjs';
import {DATA} from '../handler.mjs';
import {jsonTransport, Memo, publicSources} from '../providers.mjs';
import {sourceEpoch} from '../time.mjs';
import worker from '../../traffic-worker.mjs';

const at = text => Date.parse(text);

test('token is cached, refreshed and the local budget holds', async () => {
    let clock = 10;
    const calls = [];
    const transport = async (url, headers, data) => {
        calls.push([url, headers, data]);
        return url.includes('/token') ? {access_token: 'ephemeral-test-token', expires_in: 60} : {count: 1};
    };
    const client = new TDXClient(transport, {clock: () => clock, credentials: () => ['test-client', 'test-secret']});
    assert.deepEqual((await client.get('/api/basic/rail', 10))[0], (await client.get('/api/basic/rail', 10))[0]);
    assert.equal(calls.length, 2);
    clock = 31;
    await client.get('/api/basic/other', 10);
    assert.equal(calls.length, 3);
    clock = 71;
    await client.get('/api/basic/rail', 10);
    assert.equal(calls.filter(call => call[0].includes('/token')).length, 2);
    assert.ok(!JSON.stringify(client.health()).includes('ephemeral-test-token'));
    client.perMinute = 2;
    await assert.rejects(client.get('/api/basic/further', 10), {reason: 'local-budget'});
});

test('permission and quota stay distinct', async () => {
    for (const [code, label] of [[401, 'invalid-credentials'], [403, 'permission'], [404, 'endpoint'], [429, 'rate-limit']]) {
        const calls = [];
        const client = new TDXClient(async url => {
            calls.push(url);
            throw new HttpError(code, '90');
        }, {credentials: () => ['test', 'test']});
        await assert.rejects(client.get('/api/basic/rail', 10), {reason: label});
        assert.equal(calls.length, 1);
        if (code === 429) {
            await assert.rejects(client.get('/api/basic/bus', 10), {reason: 'cooldown'});
            assert.equal(calls.length, 1);
        }
    }
});

test('network retry is bounded and provider text never surfaces', async () => {
    const calls = [];
    const client = new TDXClient(async () => {
        calls.push(1);
        throw new NetworkError('private provider string');
    }, {sleep: async () => {}, credentials: () => ['test', 'test']});
    await assert.rejects(client.get('/api/basic/rail', 10), error => error.reason === 'network' && !error.message.includes('private'));
    assert.equal(calls.length, 2);
});

test('missing credentials and unsafe paths are refused before any request', async () => {
    let calls = 0;
    const client = new TDXClient(async () => { calls++; return {}; });
    await assert.rejects(client.get('/api/basic/rail', 10), {reason: 'needs-credentials'});
    await assert.rejects(client.get('/api/other', 10), {reason: 'invalid-request'});
    await assert.rejects(client.get('/api/basic/a b', 10), {reason: 'invalid-request'});
    await assert.rejects(client.get('/api/tourism/other', 10), {reason: 'invalid-request'});
    assert.equal(calls, 0);
});

test('the tourism OData activity path passes the path check and reaches the provider', async () => {
    const seen = [];
    const client = new TDXClient(async url => {
        seen.push(url);
        return url.includes('/token') ? {access_token: 't', expires_in: 3600} : {value: []};
    }, {sleep: async () => {}, credentials: () => ['id', 'secret']});
    const {ACTIVITY_PATH} = await import('../activities.mjs');
    const [payload] = await client.get(ACTIVITY_PATH, 60);
    assert.deepEqual(payload, {value: []});
    assert.ok(seen.some(url => url.includes('/api/tourism/service/odata/V2/Tourism/Event')));
    assert.throws(() => new TDXClient(async () => ({}), {budget: 0}), RangeError);
});

test('Retry-After accepts seconds and HTTP dates with a 30 second floor', () => {
    assert.equal(retryDelay('90'), 90);
    assert.equal(retryDelay('5'), 30);
    assert.equal(retryDelay(null), 60);
    assert.equal(retryDelay('soon'), 60);
    assert.ok(retryDelay(new Date(Date.now() + 120000).toUTCString()) > 100);
});

test('rail uses only stops in order and rolls past midnight', () => {
    const stop = (id, time, seq, flag = 0) => ({StationID: id, ArrivalTime: time, DepartureTime: time, StopSequence: seq, SuspendedFlag: flag});
    const day = '2026-12-03';
    const payload = {TrainDate: day, TrainTimetables: [
        {TrainInfo: {TrainNo: '101', SuspendedFlag: 0}, StopTimes: [stop('A', '23:55', 1), stop('C', '23:59', 2, 1), stop('B', '00:04', 3)]},
        {TrainInfo: {TrainNo: '102', SuspendedFlag: 1}, StopTimes: [stop('A', '23:55', 1), stop('B', '00:04', 2)]},
        {TrainInfo: {TrainNo: '103', SuspendedFlag: 0}, StopTimes: [stop('B', '11:10', 1), stop('A', '11:16', 2)]}
    ]};
    const [report, edges] = normalizeRail(payload, day, {A: 'taipei', B: 'zhongli', C: 'yingge'}, 'taipei', 'zhongli', 1);
    assert.equal(report.acceptedTrains, 1);
    assert.equal(edges.length, 1);
    assert.equal(edges[0].evidenceStatus, 'SCHEDULED');
    assert.equal(edges[0].arrive, at('2026-12-04T00:04:00+08:00'));
});

test('bus directions and stop ids remain separate', () => {
    const first = {RouteUID: 'TAO1', SubRouteUID: 'TAO11', Direction: 0,
        Stops: [{StopUID: 's2', StopSequence: 2}, {StopUID: 's1', StopSequence: 1}]};
    const back = {...first, Direction: 1, Stops: [{StopUID: 's3', StopSequence: 1}]};
    assert.deepEqual([...busRouteSequences([first, back])], [['["TAO1","TAO11",0]', ['s1', 's2']], ['["TAO1","TAO11",1]', ['s3']]]);
    assert.throws(() => busRouteSequences([first, first]));
});

test('bus prediction requires the same vehicle and a fresh time', () => {
    const stamp = '2026-12-02T10:00:00+08:00';
    const now = at(stamp);
    const corridor = [['TAO1', 'TAO11', 0], ['s1', 's2']];
    const base = {RouteUID: 'TAO1', SubRouteUID: 'TAO11', Direction: 0, PlateNumb: 'test-vehicle', SrcUpdateTime: stamp, StopStatus: 0};
    const first = {...base, StopUID: 's1', StopSequence: 1, EstimateTime: 60};
    const second = {...base, StopUID: 's2', StopSequence: 2, EstimateTime: 420};
    assert.equal(busVehicleWindow([first, second], corridor, 's1', 's2', now).evidenceStatus, 'ESTIMATED');
    assert.equal(busVehicleWindow([first, {...second, PlateNumb: 'other'}], corridor, 's1', 's2', now), null);
    assert.equal(busVehicleWindow([first, second], corridor, 's1', 's2', now + 120000), null);
    assert.equal(busVehicleWindow([first, {...second, Direction: 1}], corridor, 's1', 's2', now), null);
});

test('guardian adds a fresh same-vehicle edge without upgrading the scheduled graph', async () => {
    const stamp = '2026-12-02T10:00:00+08:00';
    const now = at(stamp);
    const common = {RouteUID: 'R', SubRouteUID: 'S', Direction: 0, PlateNumb: 'test-vehicle', SrcUpdateTime: stamp, StopStatus: 0};
    const first = {...common, StopUID: 'board', StopSequence: 1, EstimateTime: 60};
    const last = {...common, StopUID: 'alight', StopSequence: 2, EstimateTime: 300};
    const client = rows => ({async get(path) {
        assert.ok(path.includes('EstimatedTimeOfArrival') && path.includes('board') && path.includes('alight'));
        return [rows, now];
    }});
    const transfer = {campusStop: 'alight', routes: [{routeId: 'R', subRouteId: 'S', direction: 0, name: '測試路線',
        stops: [{id: 'board', name: '上車'}, {id: 'alight', name: '下車'}]}]};
    const base = {source: 'scheduled', validUntil: now + 600000, edges: [{mode: 'walk', to: 'bus:board'}]};
    const [graph, receipt] = await addObservedBusConnections(client([first, last]), base, transfer, now);
    assert.equal(receipt.matchedConnections, 1);
    assert.equal(graph.source, 'scheduled');
    assert.equal(graph.validUntil, now + 90000);
    assert.equal(graph.edges.at(-1).arrive, now + 300000);
    assert.ok(!JSON.stringify(graph).includes('test-vehicle'));
    assert.equal((await addObservedBusConnections(client([first, {...last, PlateNumb: 'other'}]), base, transfer, now))[0], base);
    assert.equal((await addObservedBusConnections(client([first, last]), {...base, edges: []}, transfer, now))[1].status, 'missing-transfer-walk');
});

test('THSR schedule uses its own station ids and provider', async () => {
    const day = '2026-12-03';
    const corridor = {nodes: [{id: 'thsr-taipei', kind: 'rail', thsrId: '1000'}, {id: 'thsr-taoyuan', kind: 'rail', thsrId: '1020'}, {id: 'ncu', kind: 'bus'}]};
    const client = {async get(path) {
        assert.ok(path.includes('THSR/DailyTimetable'));
        const stops = [['1000', '10:11'], ['1020', '10:32']].map(([code, clock], i) => ({StationID: code, ArrivalTime: clock, DepartureTime: clock, StopSequence: i + 1}));
        return [[{TrainDate: day, DailyTrainInfo: {TrainNo: '0817'}, StopTimes: stops}], 1];
    }};
    const [report, evidence] = await railEvidence(client, corridor, day, 'thsr-taipei', 'thsr-taoyuan');
    assert.equal(report.acceptedTrains, 1);
    assert.equal(evidence.edges[0].provider, 'TDX THSR v2');
    assert.equal(evidence.coverage.destination, 'thsr-taoyuan');
    assert.equal((await railEvidence(client, corridor, day, 'thsr-taipei', 'ncu'))[1], null);
});

test('boarding estimates filter direction, stop and age, and omit the vehicle', async () => {
    const stamp = '2026-12-02T10:00:00+08:00';
    const now = at(stamp);
    const transfer = {routes: [{routeId: 'TAO3221', subRouteId: 'TAO3221', direction: 1, stops: [{id: 'TAO9677', sequence: 1}]}]};
    const sample = {RouteUID: 'TAO3221', SubRouteUID: 'TAO3221', Direction: 1, StopUID: 'TAO9677', StopSequence: 1,
        EstimateTime: 120, StopStatus: 0, SrcUpdateTime: stamp, PlateNumb: 'fixture-only'};
    const client = {get: async () => [[sample, {...sample, Direction: 0, EstimateTime: 0}], now]};
    const row = (await boardingArrivals(client, transfer, () => now)).arrivals[0];
    assert.equal(row.estimatedAt, now + 120000);
    assert.equal(row.status, 'ESTIMATED');
    assert.ok(!JSON.stringify(row).includes('fixture-only'));
    assert.equal((await boardingArrivals(client, transfer, () => now + 90000)).arrivals[0].status, 'STALE');
});

test('N1 zero, null, missing and terminal flags are distinct', () => {
    const stamp = '2026-12-02T10:00:00+08:00';
    const now = at(stamp);
    const record = {SrcUpdateTime: stamp, StopStatus: 0};
    for (const [change, reason] of [[{}, 'missing-estimate-field'], [{EstimateTime: null}, 'null-estimate'],
        [{EstimateTime: 0}, 'due'], [{StopStatus: 1}, 'not-dispatched'], [{StopStatus: 2}, 'stop-skipped'],
        [{StopStatus: 3}, 'last-service-passed'], [{StopStatus: 4}, 'not-operating-today']]) {
        assert.equal(boardingStatus({...record, ...change}, now).reason, reason);
    }
    assert.equal(boardingStatus({...record, EstimateTime: 0}, now + 1000).reason, 'prediction-elapsed');
    assert.equal(boardingStatus(record, now + 90000).status, 'STALE');
    assert.equal(boardingStatus({...record, PlateNumb: '-1', EstimateTime: 0}, now).reason, 'no-active-vehicle');
    const later = boardingStatus({...record, StopStatus: 1, NextBusTime: '2026-12-02T10:05:00+08:00'}, now);
    assert.equal(later.nextScheduledAt, now + 300000);
    assert.ok(!('estimatedAt' in later));
    assert.equal(boardingStatus({...record, SrcUpdateTime: '2026-12-02T10:00:00'}, now).reason, 'missing-source-time');
});

test('bus model needs an exact stop sequence, profile and walk', () => {
    const now = at('2026-12-02T10:00:00+08:00');
    const ids = {RouteUID: 'r', SubRouteUID: 'sr', Direction: 0};
    const stops = [['UID1', 'id1'], ['UID2', 'id2'], ['UID3', 'id3']].map(([uid, pid], i) => ({id: uid, sequence: i + 1, providerStopId: pid, name: uid}));
    const transfer = {campusStop: 'UID3', routes: [{routeId: 'r', subRouteId: 'sr', direction: 0, stops, name: '132'}],
        transfers: [{boardingStop: 'UID1', walk: {status: 'ok', to: 'UID1', from: 'zhongli', seconds: 200, meters: 300, retrievedAt: now}}]};
    const schedule = [{...ids, Timetables: [{TripID: 't', ServiceDay: {Thursday: 1},
        StopTimes: [{StopUID: 'UID1', DepartureTime: '10:30', StopSequence: 1}]}]}];
    const times = [{FromStopID: 'id1', ToStopID: 'id2', RunTime: 110}, {FromStopID: 'id2', ToStopID: 'id3', RunTime: 220}];
    const profile = [{...ids, retrievedAt: now, TravelTimes: [{Weekday: 99, StartHour: 10, EndHour: 10, S2STimes: times}]}];
    const [edges] = buildBusEdges(transfer, schedule, profile, '2026-12-03', now, now);
    assert.deepEqual(edges.map(edge => edge.mode), ['walk', 'bus']);
    assert.equal(edges[1].arrive - edges[1].depart, 330000);
    assert.equal(edges[1].evidenceStatus, 'ESTIMATED');
    times[1].FromStopID = 'UID2';
    assert.deepEqual(buildBusEdges(transfer, schedule, profile, '2026-12-03', now, now)[0], []);
});

test('station delay applies with conservative train matching', () => {
    const stamp = '2026-12-03T10:00:00+08:00';
    const now = sourceEpoch(stamp);
    const board = {SrcUpdateTime: stamp, StationLiveBoards: [{StationID: '1000', TrainNo: '117', RunningStatus: 1,
        DelayTime: 10, ScheduleDepartureTime: '10:05', UpdateTime: stamp}]};
    const rows = railStationObservations(board, '1000', '2026-12-03', now);
    assert.equal(rows.length, 1);
    assert.deepEqual(railStationObservations(board, '1000', '2026-12-03', now + 90000), []);
    const edge = {id: 'train1', mode: 'rail', from: 'taipei', to: 'zhongli', provider: 'TDX TRA v3', providerId: '117',
        serviceDate: '2026-12-03', depart: now + 300000, arrive: now + 1800000};
    const graph = {serviceDate: '2026-12-03', edges: [edge, {...edge, from: 'yingge'}], source: 'scheduled', validUntil: now + 600000};
    const updated = overlayRailStation(graph, rows, 'taipei');
    assert.equal(updated.source, 'scheduled');
    assert.equal(updated.edges.length, 1);
    assert.equal(updated.edges[0].depart, edge.depart + 600000);
    assert.equal(overlayRailStation(graph, [...rows, ...rows], 'taipei'), graph);
});

test('YouBike must have bikes and return spaces', () => {
    const stamp = '2026-12-03T10:00:00+08:00';
    const now = sourceEpoch(stamp);
    const source = DATA.bikeRoutes['taipei-ncu'];
    const route = {...source, retrievedAt: now, first: {...source.first, retrievedAt: now}, last: {...source.last, retrievedAt: now}};
    const available = [{StationUID: route.pickup.id, SrcUpdateTime: stamp, ServiceStatus: 1, AvailableRentBikes: 1},
        {StationUID: route.dropoff.id, SrcUpdateTime: stamp, ServiceStatus: 1, AvailableReturnBikes: 1}];
    const [edges, status] = bikeEdges(route, available, now);
    assert.deepEqual(edges.map(leg => leg.mode), ['walk', 'bike', 'walk']);
    assert.equal(status, 'conditional');
    available[1].AvailableReturnBikes = 0;
    assert.equal(bikeEdges(route, available, now)[1], 'no-return-spaces');
    available[0].AvailableRentBikes = 0;
    assert.equal(bikeEdges(route, available, now)[1], 'no-bikes');
    assert.equal(bikeEdges(route, available, now + 180000)[1], 'stale');
});

test('transport turns redirects, errors and bad JSON into sanitized failures', async () => {
    const reply = (status, body, headers = {}) => async () => new Response(body, {status, headers});
    await assert.rejects(jsonTransport(reply(302, null, {Location: 'https://elsewhere.test'}))('https://x.test'), {code: 302});
    await assert.rejects(jsonTransport(reply(429, 'slow down', {'Retry-After': '120'}))('https://x.test'), {code: 429, retryAfter: '120'});
    await assert.rejects(jsonTransport(reply(200, '<html>'))('https://x.test'), error => error.message === 'invalid JSON');
    await assert.rejects(jsonTransport(async () => { throw new TypeError('dns'); })('https://x.test'), NetworkError);
    let seen;
    await jsonTransport(async (url, init) => { seen = init; return new Response('{"ok":1}'); })('https://x.test', {A: '1'}, 'a=b');
    assert.equal(seen.method, 'POST');
    assert.equal(seen.redirect, 'manual');
    assert.equal(seen.headers.A, '1');
});

test('walk and weather results are memoized, failures briefly', async () => {
    let clock = 0;
    let calls = 0;
    const transport = async url => {
        calls++;
        if (url.includes('open-meteo')) throw new HttpError(503);
        return {code: 'Ok', routes: [{duration: 61.2, distance: 80.6, geometry: {type: 'LineString', coordinates: [[0, 0], [1, 1]]}}]};
    };
    const sources = publicSources({transport, memo: new Memo(() => clock), wait: async () => {}, now: () => 5});
    const a = {id: 'a', lat: 1, lon: 2};
    const b = {id: 'b', lat: 3, lon: 4};
    const first = await sources.walk(a, b);
    assert.deepEqual([first.status, first.seconds, first.meters, first.retrievedAt], ['ok', 62, 81, 5]);
    await sources.walk(a, b);
    assert.equal(calls, 1);
    assert.deepEqual(await sources.weather(a), {status: 'unavailable', http: 503});
    clock = 46;
    await sources.weather(a);
    assert.equal(calls, 3);
    assert.deepEqual(await publicSources({weatherDisabled: true}).weather(a), {status: 'disabled'});
});

test('Worker answers 503 without TDX secrets and never forwards other methods', async () => {
    const env = {ASSETS: {fetch: async () => new Response('asset')}};
    const missing = await worker.fetch(new Request('https://node.test/api/corridors'), env);
    assert.equal(missing.status, 503);
    assert.equal(missing.headers.get('Cache-Control'), 'no-store');
    const post = await worker.fetch(new Request('https://node.test/api/corridors', {method: 'POST'}), env);
    assert.equal(post.status, 405);
    const session = await worker.fetch(new Request('https://node.test/api/account/session'), env);
    assert.deepEqual(await session.json(), {available: false, user: null});
    assert.equal((await worker.fetch(new Request('https://node.test/api/other'), env)).status, 404);
    assert.equal(await (await worker.fetch(new Request('https://node.test/manifest.webmanifest'), env)).text(), 'asset');
});

test('Worker serves the corridor list once TDX secrets exist', async () => {
    const env = {TDX_CLIENT_ID: 'id', TDX_CLIENT_SECRET: 'secret', ASSETS: {fetch: async () => new Response('asset')}};
    const response = await worker.fetch(new Request('https://node.test/api/corridors'), env);
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(await response.json()), ['taipei-ncu', 'thsr-ncu']);
});

test('a short 429 waits and retries once; a long Retry-After starts a cooldown', async () => {
    let calls = 0;
    let time = 0;
    const waits = [];
    const make = header => {
        calls = 0; waits.length = 0;
        return new TDXClient(async url => {
            if (url.includes('/token')) return {access_token: 't', expires_in: 3600};
            calls++;
            if (calls === 1) throw new HttpError(429, header);
            return {ok: true};
        }, {credentials: () => ['id', 'secret'], sleep: async s => { waits.push(s); time += s; }, maxBudget: 60, budget: 20, perMinute: 6, clock: () => time});
    };
    const [payload] = await make('1').get('/api/basic/rail', 10);
    assert.deepEqual(payload, {ok: true});
    assert.equal(calls, 2);
    assert.ok(waits.some(s => s >= 1));
    const missing = make(null);
    assert.deepEqual((await missing.get('/api/basic/rail', 10))[0], {ok: true});
    const long = make('120');
    await assert.rejects(long.get('/api/basic/rail', 10), {reason: 'rate-limit'});
    await assert.rejects(long.get('/api/basic/other', 10), {reason: 'cooldown'});
});
