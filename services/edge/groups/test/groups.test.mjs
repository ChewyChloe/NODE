import assert from 'node:assert/strict';
import test from 'node:test';
import {groupResponse} from '../handler.mjs';
import {memoryD1} from '../../account/test/d1.mjs';

const NOW = Date.parse('2026-12-22T10:00:00+08:00');
const ME = {name: '小禾', start: '10:00', end: '16:00'};
let address = 0;
function setup() {
    const env = {DB: memoryD1()}, clock = {now: NOW};
    const call = async (path, method = 'GET', body, key) => {
        const request = new Request('https://node.test/api/groups' + path, {method, body: body && JSON.stringify(body),
            headers: {...(key ? {'X-Node-Member': key} : {}), 'CF-Connecting-IP': clock.ip ?? 'ip' + address++}});
        const response = await groupResponse(request, env, new URL(request.url), {now: () => clock.now});
        return {status: response.status, body: await response.json()};
    };
    const start = async (more = {}) => (await call('', 'POST', {...ME, date: '2026-12-25', title: '看展', ...more})).body;
    const join = (made, more = {}) => call(`/${made.group.id}/join`, 'POST', {invite: made.invite, name: '小岑', start: '12:00', end: '18:00', ...more});
    return {env, clock, call, start, join};
}

test('two phones share one trip: preview, join, propose, vote and see each other', async () => {
    const {call, start, join} = setup();
    const made = await start();
    const at = '/' + made.group.id;
    assert.deepEqual((await call(at + '/preview', 'POST', {invite: made.invite})).body, {title: '看展', date: '2026-12-25', host: '小禾', count: 1});
    const friend = (await join(made)).body;
    assert.deepEqual(friend.group.members.map(row => [row.name, row.start, row.end, row.owner]), [['小禾', '10:00', '16:00', true], ['小岑', '12:00', '18:00', false]]);
    const option = (await call(at + '/options', 'POST', {station: 'taoyuan', note: '軌道願景館'}, friend.key)).body.options[0];
    await call(at + '/vote', 'PUT', {option: option.id}, friend.key);
    const seen = (await call(at, 'GET', undefined, made.key)).body;
    assert.equal(seen.members[1].vote, option.id);
    assert.equal(seen.owner, true);
    await call(`${at}/options/${option.id}`, 'DELETE', undefined, made.key);
    assert.deepEqual((await call(at, 'GET', undefined, friend.key)).body.members.map(row => row.vote), [null, null]);
});

test('nothing opens without the invite code or a member key, and keys are stored only as hashes', async () => {
    const {env, call, start} = setup();
    const made = await start(), other = await start();
    const at = '/' + made.group.id;
    for (const invite of [undefined, '', 'guess', other.invite]) assert.equal((await call(at + '/preview', 'POST', {invite})).status, 404);
    for (const key of [undefined, 'guess', other.key]) {
        assert.equal((await call(at, 'GET', undefined, key)).status, 403);
        assert.equal((await call(at + '/me', 'DELETE', undefined, key)).status, 403);
    }
    const {results} = await env.DB.prepare('SELECT * FROM trip_members, trip_groups').all();
    assert.doesNotMatch(JSON.stringify(results), new RegExp(`${made.key}|${made.invite}`));
});

test('the starter can take someone out, and the old link stops working', async () => {
    const {call, start, join} = setup();
    const made = await start();
    const at = '/' + made.group.id;
    const friend = (await join(made)).body;
    assert.equal((await call(`${at}/members/${made.group.me}`, 'DELETE', undefined, friend.key)).status, 403, 'a friend cannot remove others');
    const after = (await call(`${at}/members/${friend.group.me}`, 'DELETE', undefined, made.key)).body;
    assert.equal(after.group.members.length, 1);
    assert.equal((await call(at, 'GET', undefined, friend.key)).status, 403);
    assert.equal((await join(made)).status, 404);
    assert.equal((await join({...made, invite: after.invite})).status, 200);
});

test('leaving removes that person; when the starter leaves, everything is deleted', async () => {
    const {env, call, start, join} = setup();
    const made = await start();
    const at = '/' + made.group.id;
    const friend = (await join(made)).body;
    await call(at + '/options', 'POST', {station: 'zhongli'}, friend.key);
    await call(at + '/me', 'DELETE', undefined, friend.key);
    assert.equal((await call(at, 'GET', undefined, made.key)).body.members.length, 1);
    await call(at + '/me', 'DELETE', undefined, made.key);
    for (const table of ['trip_groups', 'trip_members', 'trip_options'])
        assert.equal((await env.DB.prepare('SELECT * FROM ' + table).all()).results.length, 0, table);
});

test('a trip disappears seven days after its date', async () => {
    const {env, clock, call, start} = setup();
    const made = await start();
    clock.now = Date.parse('2027-01-01T23:00:00+08:00');
    assert.equal((await call('/' + made.group.id, 'GET', undefined, made.key)).status, 200);
    clock.now = Date.parse('2027-01-02T00:30:00+08:00');
    assert.equal((await call('/' + made.group.id, 'GET', undefined, made.key)).status, 404);
    assert.equal((await env.DB.prepare('SELECT * FROM trip_members').all()).results.length, 0);
});

test('bad input, full groups and floods are refused', async () => {
    const {clock, call, start, join} = setup();
    for (const bad of [{date: '2026-12-21'}, {date: '2027-02-30'}, {date: '2027-12-25'}, {name: ' '}, {name: 'x'.repeat(21)}, {start: '16:00', end: '10:00'}, {end: '25:00'}])
        assert.equal((await call('', 'POST', {...ME, date: '2026-12-25', ...bad})).status, 400, JSON.stringify(bad));
    const made = await start();
    const at = '/' + made.group.id;
    assert.equal((await call(at + '/options', 'POST', {station: '<b>'}, made.key)).status, 400);
    assert.equal((await call(at + '/vote', 'PUT', {option: 'none'}, made.key)).status, 400);
    assert.equal((await call(at + '/me', 'PUT', {...ME, name: 'x'.repeat(5000)}, made.key)).status, 413);
    assert.equal((await call(at + '/me', 'PUT', {...ME, name: '小\u202E禾\n'}, made.key)).body.members[0].name, '小 禾');
    const answers = [];
    for (let i = 0; i < 8; i++) answers.push((await join(made)).status);
    assert.deepEqual(answers, [200, 200, 200, 200, 200, 200, 200, 409]);
    clock.ip = 'one';
    for (let i = 0; i < 12; i++) await call(at + '/preview', 'POST', {invite: 'guess' + i});
    assert.equal((await call(at + '/preview', 'POST', {invite: made.invite})).status, 429);
});
