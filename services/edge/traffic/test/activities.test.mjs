import assert from 'node:assert/strict';
import test from 'node:test';
import {ProviderFailure} from '../tdx-client.mjs';
import {normalizeActivity, taoyuanActivities} from '../activities.mjs';
import worker from '../../traffic-worker.mjs';

const now = Date.parse('2026-12-10T10:00:00+08:00');
const row = (id, start, end, extra = {}) => ({ActivityID: id, ActivityName: '活動' + id, Location: '桃園市立圖書館',
    StartTime: start + 'T00:00:00+08:00', EndTime: end + 'T23:59:00+08:00', ...extra});
const client = rows => ({get: async () => { if (rows instanceof Error) throw rows; return [rows, now]; }});

test('TDX Taoyuan activities keep ongoing rows, soonest first, in the app shape', async () => {
    const [code, body] = await taoyuanActivities(client([row('B', '2026-12-12', '2026-12-12', {Charge: '免費參加'}),
        row('A', '2026-12-05', '2026-12-20', {WebsiteUrl: 'https://example.org/a'}), row('OLD', '2026-11-01', '2026-11-30'),
        {ActivityID: 'X'}]), now);
    assert.equal(code, 200);
    assert.deepEqual(body.items.map(item => item.id), ['tdx-a', 'tdx-b']);
    assert.equal(body.items[0].originalSource, 'https://example.org/a');
    assert.equal(body.items[1].price, '免費');
    assert.equal(body.items[0].region, 'taoyuan');
    assert.ok(body.sourceURL.startsWith('https://') && Number.isFinite(Date.parse(body.retrievedAt)));
});

test('TDX activity failures are reported, never an empty success', async () => {
    assert.equal((await taoyuanActivities(client(new ProviderFailure('authentication', 401)), now))[0], 502);
    assert.equal((await taoyuanActivities(client({}), now))[0], 502);
    assert.equal(normalizeActivity({ActivityID: 'A', ActivityName: 'x', StartTime: '2026-12-20', EndTime: '2026-12-01'}), null);
});

test('without TDX secrets the worker still answers weather and names the missing key', async () => {
    const env = {NODE_DISABLE_PUBLIC_WEATHER: '1', ASSETS: {fetch: async () => new Response('asset')}};
    const status = await worker.fetch(new Request('https://node.test/api/station-status?station=taoyuan'), env);
    assert.equal(status.status, 200);
    const body = await status.json();
    assert.equal(body.rail.status, 'not-configured');
    assert.equal(body.weather.status, 'disabled');
    const activities = await worker.fetch(new Request('https://node.test/api/activities?city=Taoyuan'), env);
    assert.equal(activities.status, 503);
    assert.deepEqual(await activities.json(), {error: 'traffic-not-configured'});
});
