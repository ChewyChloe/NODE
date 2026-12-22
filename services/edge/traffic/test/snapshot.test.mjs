import assert from 'node:assert/strict';
import test from 'node:test';
import {SNAPSHOT_MAX_AGE, withSnapshot} from '../snapshot.mjs';
import {railEvidence} from '../traffic.mjs';
import {buildBusEdges} from '../bus-planning.mjs';
import {ProviderFailure} from '../tdx-client.mjs';
import {DATA} from '../handler.mjs';

const NOW = Date.parse('2026-12-23T08:00:00+08:00');
const snapshot = {fetchedAt: NOW - 86400000,
    tra: {sourceUpdated: '2026-12-07T17:09:54+08:00', days: {'2026-12-23': [0, 1]}, trains: [
        ['1100', [[3, '1080', '08:58', '09:00'], [5, '1100', '09:14', '09:15']]],
        ['2200', [[8, '1070', '23:50', '23:52'], [9, '1080', '00:10', '00:11'], [11, '1100', '00:25', '00:26']]]]},
    thsr: {days: {}, trains: []},
    bus: {schedule: [{RouteUID: 'TAO133'}, {RouteUID: 'TAO3220'}], travel: [{RouteUID: 'TAO3220'}]}};
const offline = {get: async () => { throw new ProviderFailure('rate-limit', 429); }, health: () => ({})};

test('fixed rail timetable comes from the snapshot without a provider call, including trains after midnight', async () => {
    const client = withSnapshot(offline, snapshot, () => NOW);
    const [report, plan] = await railEvidence(client, DATA.corridors['taipei-ncu'], '2026-12-23', 'taoyuan', 'zhongli');
    assert.equal(report.status, 'verified-sample');
    assert.equal(plan.asOf, snapshot.fetchedAt);
    assert.equal(plan.validUntil, NOW + 3600000);
    const late = plan.edges.find(edge => edge.providerId === '2200');
    assert.equal(late.depart, Date.parse('2026-12-24T00:11:00+08:00'));
});

test('an uncovered date or an old snapshot goes back to the provider', async () => {
    const corridor = DATA.corridors['taipei-ncu'];
    const [missing] = await railEvidence(withSnapshot(offline, snapshot, () => NOW), corridor, '2027-02-01', 'taoyuan', 'zhongli');
    assert.equal(missing.reason, 'rate-limit');
    const later = NOW + SNAPSHOT_MAX_AGE;
    const [old] = await railEvidence(withSnapshot(offline, snapshot, () => later), corridor, '2026-12-23', 'taoyuan', 'zhongli');
    assert.equal(old.reason, 'rate-limit');
});

test('bus schedule needs every requested route; live feeds are never answered from the snapshot', async () => {
    const client = withSnapshot(offline, snapshot, () => NOW);
    const query = ids => '/api/basic/v2/Bus/Schedule/City/Taoyuan?%24filter=' + encodeURIComponent(ids.map(id => `RouteUID eq '${id}'`).join(' or '));
    assert.equal((await client.get(query(['TAO133', 'TAO3220'])))[0].length, 2);
    await assert.rejects(client.get(query(['TAO133', 'TAO999'])), {reason: 'rate-limit'});
    await assert.rejects(client.get('/api/basic/v3/Rail/TRA/StationLiveBoard/Station/1080'), {reason: 'rate-limit'});
});

test('no bus is offered on a weekday national holiday', () => {
    assert.deepEqual(buildBusEdges({routes: [], transfers: []}, [], [], '2026-12-25', NOW, NOW), [[], ['holiday-schedule-unconfirmed']]);
});
