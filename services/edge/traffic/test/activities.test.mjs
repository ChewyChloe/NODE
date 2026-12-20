import assert from 'node:assert/strict';
import test from 'node:test';
import {ProviderFailure} from '../tdx-client.mjs';
import {normalizeActivity, taoyuanActivities} from '../activities.mjs';
import worker from '../../traffic-worker.mjs';

const now = Date.parse('2026-12-10T10:00:00+08:00');
const row = (id, start, end, extra = {}) => ({EventID: 'Event_376430000A_' + id, EventName: '活動' + id,
    PostalAddress: {City: '桃園市', Town: '桃園區', StreetAddress: '桃園市立圖書館'}, EventStatus: 'EventScheduled',
    StartDateTime: start + 'T00:00:00+08:00', EndDateTime: end + 'T23:59:00+08:00', ...extra});
const client = rows => ({get: async () => { if (rows instanceof Error) throw rows; return [rows, now]; }});

test('TDX Taoyuan activities keep ongoing rows, soonest first, in the app shape', async () => {
    const [code, body] = await taoyuanActivities(client({value: [row('B', '2026-12-12', '2026-12-12', {IsAccessibleForFree: 1}),
        row('A', '2026-12-05', '2026-12-20', {WebsiteUrl: 'https://example.org/a'}), row('OLD', '2026-11-01', '2026-11-30'),
        row('NTPC', '2026-12-05', '2026-12-20', {PostalAddress: {City: '新北市'}}), {EventID: 'X'}]}), now);
    assert.equal(code, 200);
    assert.deepEqual(body.items.map(item => item.id), ['tour-event_376430000a_a', 'tour-event_376430000a_b']);
    assert.equal(body.items[0].venue, '桃園市立圖書館');
    assert.equal(body.items[0].originalSource, 'https://example.org/a');
    assert.equal(body.items[1].price, '免費');
    assert.equal(body.items[0].region, 'taoyuan');
    assert.ok(body.sourceURL.startsWith('https://') && Number.isFinite(Date.parse(body.retrievedAt)));
});

test('TDX activity failures are reported, never an empty success', async () => {
    assert.equal((await taoyuanActivities(client(new ProviderFailure('authentication', 401)), now))[0], 502);
    assert.equal((await taoyuanActivities(client({}), now))[0], 502);
    assert.equal(normalizeActivity({EventID: 'A', EventName: 'x', StartDateTime: '2026-12-20', EndDateTime: '2026-12-01'}), null);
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

test('activity keeps provider fee text, coordinates and reservation link, and leaves unknowns null', () => {
    const row = normalizeActivity({EventID: 'B', EventName: '市集', StartDateTime: '2026-12-01T09:00:00+08:00', EndDateTime: '2026-12-30T17:00:00+08:00',
        PostalAddress: {City: '桃園市', Town: '中壢區'}, PositionLat: 24.95, PositionLon: 121.22, FeeInfo: '每人 100 元',
        IsAccessibleForFree: '0', ReservationURLs: [{URL: 'https://example.org/book'}], Organizations: [{Name: '中壢區公所'}]});
    assert.equal(row.price, '每人 100 元');
    assert.deepEqual([row.lat, row.lon], [24.95, 121.22]);
    assert.equal(row.reservation, 'https://example.org/book');
    assert.equal(row.organizer, '中壢區公所');
    assert.equal(row.registrationDeadline, null);
    const bare = normalizeActivity({EventID: 'C', EventName: 'x', StartDateTime: '2026-12-01', EndDateTime: '2026-12-02', IsAccessibleForFree: '0', PositionLat: 0, PositionLon: 0});
    assert.equal(bare.price, null);
    assert.equal(bare.lat, null);
});
