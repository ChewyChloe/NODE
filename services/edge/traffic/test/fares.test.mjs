import assert from 'node:assert/strict';
import test from 'node:test';
import {applyFares, busFare, thsrFare, traFare} from '../fares.mjs';
import {ProviderFailure} from '../tdx-client.mjs';
import {DATA} from '../handler.mjs';

const fares = rows => rows.map(([TicketType, FareClass, Price, CabinClass]) => ({TicketType, FareClass, Price, CabinClass}));

test('TRA takes the dearest adult one-way fare across train types', () => {
    const payload = {ODFares: [
        {OriginStation: {StationID: '1000'}, DestinationStation: {StationID: '1070'}, TrainType: 6, Fares: fares([[1, 1, 41], [1, 3, 21]])},
        {OriginStation: {StationID: '1000'}, DestinationStation: {StationID: '1070'}, TrainType: 1, Fares: fares([[1, 1, 64], [2, 1, 128]])}
    ]};
    assert.equal(traFare(payload, '1000', '1070').price, 64);
    assert.equal(traFare(payload, '1070', '1000'), null, 'other direction is not assumed');
    assert.equal(traFare({ODFares: [{OriginStation: {StationID: '1000'}, DestinationStation: {StationID: '1070'}, Fares: fares([[1, 1, -5]])}]}, '1000', '1070'), null);
    assert.equal(traFare({}, '1000', '1070'), null);
});

test('TRA prices the shorter way round the island, not the 2018 dollar loop', () => {
    const row = (TrainType, Direction, price) => ({OriginStationID: '1000', DestinationStationID: '1100', TrainType, Direction, Fares: fares([[1, 1, price]])});
    const payload = {ODFares: [row(11, '順行', 2018), row(6, '順行', 1301), row(11, '逆行', 132), row(6, '逆行', 85)]};
    assert.equal(traFare(payload, '1000', '1100').price, 132);
});

test('THSR uses the standard reserved adult fare and refuses ambiguity', () => {
    const row = (Fares) => ({OriginStationID: '0990', DestinationStationID: '1040', Fares});
    assert.equal(thsrFare([row(fares([[1, 1, 160, 1], [1, 1, 305, 2], [1, 1, 155, 3]]))], '0990', '1040').price, 160);
    assert.equal(thsrFare([row(fares([[1, 1, 160, 1]])), row(fares([[1, 1, 170, 1]]))], '0990', '1040'), null);
});

test('bus fares: free routes are 0, otherwise the highest adult section fare', () => {
    assert.equal(busFare([{RouteID: '133', IsFreeBus: 1}], '133').price, 0);
    const paid = [{RouteID: '133', IsFreeBus: 0, SectionFares: [{Fares: fares([[1, 1, 18], [1, 2, 15]])}, {Fares: fares([[1, 1, 36]])}]}];
    assert.equal(busFare(paid, '133').price, 36);
    assert.equal(busFare(paid, '132'), null);
});

test('fares attach to legs; failures leave legs unknown and use few lookups', async () => {
    const corridor = {...DATA.corridors['taipei-ncu'], railTransfer: 'zhongli'};
    const edge = (from, to) => ({mode: 'rail', provider: 'TDX TRA v3', from, to});
    const plan = {coverage: {origin: 'taipei', destination: 'ncu'}, edges: [
        edge('taipei', 'yingge'), edge('yingge', 'zhongli'), edge('taipei', 'zhongli'), edge('banqiao', 'shulin'),
        {mode: 'bus', providerId: '133'}, {mode: 'walk', meters: 300}
    ]};
    const asked = [];
    const client = {async get(path) {
        asked.push(path);
        if (path.includes('/1070/to/1100')) throw new ProviderFailure('provider');
        if (path.includes('RouteFare')) return [[{RouteID: '133', IsFreeBus: 0, SectionFares: [{Fares: fares([[1, 1, 18]])}]}], 5];
        const [, a, b] = /ODFare\/(\d+)\/to\/(\d+)/.exec(path);
        return [{ODFares: [{OriginStation: {StationID: a}, DestinationStation: {StationID: b}, Fares: fares([[1, 1, 50]])}]}, 5];
    }};
    const [priced, report] = await applyFares(client, plan, corridor, DATA.busTransfer);
    assert.equal(asked.length, 4, 'banqiao-shulin is not a useful pair');
    assert.deepEqual(priced.edges.map(row => row.fare), [50, null, 50, null, 18, undefined]);
    assert.equal(priced.edges[0].fareCheckedAt, 5);
    assert.equal(report.status, 'partial');
});
