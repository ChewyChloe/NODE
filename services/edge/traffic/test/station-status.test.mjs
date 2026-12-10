import assert from 'node:assert/strict';
import test from 'node:test';
import {ProviderFailure} from '../tdx-client.mjs';
import {railStatus} from '../station-status.mjs';
import {trafficResponse} from '../handler.mjs';
import {sourceEpoch} from '../time.mjs';

const stamp = '2026-12-03T10:00:00+08:00';
const now = sourceEpoch(stamp);
const row = (no, status, delay = 0) => ({StationID: '1080', TrainNo: no, RunningStatus: status, DelayTime: delay,
    ScheduleDepartureTime: '10:05', UpdateTime: stamp});
const client = payload => ({get: async () => { if (payload instanceof Error) throw payload; return [payload, now]; }});

test('station status summarises delays and cancellations from a fresh board', async () => {
    const board = {SrcUpdateTime: stamp, StationLiveBoards: [row('1', 0), row('2', 1, 7), row('3', 1, 3), row('4', 2)]};
    const result = await railStatus(client(board), '1080', now);
    assert.equal(result.status, 'ok');
    assert.deepEqual([result.trains, result.delayed, result.cancelled, result.maxDelayMinutes], [4, 2, 1, 7]);
});

test('station status never reports a stale or failed board as on time', async () => {
    const board = {SrcUpdateTime: stamp, StationLiveBoards: [row('1', 0)]};
    assert.equal((await railStatus(client(board), '1080', now + 120000)).status, 'stale');
    assert.equal((await railStatus(client(new ProviderFailure('timeout')), '1080', now)).status, 'unavailable');
    assert.equal((await railStatus(client({StationLiveBoards: []}), '1080', now)).status, 'unavailable');
});

test('station status endpoint only answers Taoyuan phase-one stations', async () => {
    const deps = {tdx: client({SrcUpdateTime: stamp, StationLiveBoards: []}), weather: async () => ({status: 'ok'}), now: () => now};
    const [code, body] = await trafficResponse(new URL('https://x/api/station-status?station=taoyuan'), deps);
    assert.equal(code, 200);
    assert.equal(body.rail.status, 'ok');
    assert.equal(body.rail.trains, 0);
    assert.equal(body.weather.status, 'ok');
    assert.equal((await trafficResponse(new URL('https://x/api/station-status?station=taipei'), deps))[0], 404);
});
