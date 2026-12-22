import assert from 'node:assert/strict';
import test from 'node:test';
import {accountResponse} from '../handler.mjs';
import {CALENDAR_SCOPE} from '../calendar.mjs';
import {memoryD1} from './d1.mjs';

const ORIGIN = 'https://node.test';
const NOW = Date.parse('2026-12-22T10:00:00+08:00');

/** Google's token, revoke and event endpoints, with one switch per behaviour under test. */
function setup() {
    const env = {DB: memoryD1(), GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret'};
    const google = {sub: 'g1', scope: 'openid ' + CALENDAR_SCOPE, refresh: 'refresh-secret', grant: true, pages: [[]], calls: []};
    let nonce;
    const fetch = async (address, options = {}) => {
        const url = new URL(address);
        google.calls.push({url, options});
        if (url.pathname === '/revoke') return new Response('{}');
        if (url.pathname === '/token') {
            if (options.body.get('grant_type') === 'refresh_token') {
                return google.grant ? Response.json({access_token: 'access'}) : Response.json({error: 'invalid_grant'}, {status: 400});
            }
            const claims = {iss: 'https://accounts.google.com', aud: 'client', sub: google.sub, name: '小明', nonce, exp: NOW / 1000 + 60};
            return Response.json({id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`, scope: google.scope, refresh_token: google.refresh});
        }
        const page = Number(url.searchParams.get('pageToken') ?? 0);
        return Response.json({items: google.pages[page], ...(page + 1 < google.pages.length ? {nextPageToken: String(page + 1)} : {})});
    };
    const call = (path, cookie = '', method = 'GET') => {
        const request = new Request(ORIGIN + path, {method, headers: {Cookie: cookie, ...(method === 'GET' ? {} : {'X-Node-Account': '1', Origin: ORIGIN})}});
        return accountResponse(request, env, new URL(request.url), {fetch, now: () => NOW});
    };
    const consent = async (path, cookie) => {
        const begun = await call(path, cookie);
        const target = new URL(begun.headers.get('Location'), ORIGIN);
        nonce = target.searchParams.get('nonce');
        const back = await call('/api/auth/google/callback?code=c&state=' + target.searchParams.get('state'), begun.headers.get('Set-Cookie')?.split(';')[0]);
        return {target, back, cookie: back.headers.getSetCookie().find(value => value.startsWith('__Host-node_session='))?.split(';')[0]};
    };
    const signIn = async sub => { google.sub = sub; return (await consent('/api/auth/google/start')).cookie; };
    const connect = cookie => consent('/api/auth/google/calendar', cookie);
    const read = async cookie => (await call('/api/account/calendar', cookie)).json();
    return {env, google, call, signIn, connect, read};
}
const timed = (id, more = {}) => ({id, summary: id, start: {dateTime: '2026-12-23T10:00:00+08:00'}, end: {dateTime: '2026-12-23T11:00:00+08:00'}, ...more});

test('signing in never asks for the calendar; connecting asks for read-only events', async () => {
    const {call, signIn, connect, read} = setup();
    const login = new URL((await call('/api/auth/google/start')).headers.get('Location'));
    assert.equal(login.searchParams.get('scope'), 'openid profile');
    assert.equal((await call('/api/auth/google/calendar')).headers.get('Location'), '/#local-account', 'needs a session');
    const cookie = await signIn('g1');
    assert.deepEqual(await read(cookie), {connected: false});
    const {target, back} = await connect(cookie);
    assert.equal(target.searchParams.get('scope'), 'openid https://www.googleapis.com/auth/calendar.events.readonly');
    assert.equal(target.searchParams.get('login_hint'), 'g1');
    assert.equal(back.headers.get('Location'), '/?calendar=connected#local-calendar-import');
});

test('events are reduced, and free, declined and cancelled ones are left out', async () => {
    const {google, signIn, connect, read} = setup();
    const cookie = await signIn('g1');
    await connect(cookie);
    google.pages = [[timed('會議', {location: '中央大學', description: 'private'}), timed('b', {transparency: 'transparent'}), timed('c', {status: 'cancelled'})],
        [timed('d', {attendees: [{self: true, responseStatus: 'declined'}]}), {id: 'e', summary: '假期', start: {date: '2026-12-25'}, end: {date: '2026-12-26'}}]];
    const body = await read(cookie);
    assert.equal(body.complete, true);
    assert.deepEqual(body.events, [
        {id: '會議', title: '會議', location: '中央大學', allDay: false, start: Date.parse('2026-12-23T10:00:00+08:00'), end: Date.parse('2026-12-23T11:00:00+08:00')},
        {id: 'e', title: '假期', location: '', allDay: true, start: '2026-12-25', end: '2026-12-26'}]);
    google.pages = Array.from({length: 6}, () => []);
    assert.equal((await read(cookie)).complete, false, 'a cut-off list says so');
});

test('the refresh token is encrypted and event contents are not stored', async () => {
    const {env, google, signIn, connect, read} = setup();
    const cookie = await signIn('g1');
    await connect(cookie);
    google.pages = [[timed('秘密會議')]];
    await read(cookie);
    const row = await env.DB.prepare('SELECT * FROM calendars').first();
    assert.doesNotMatch(JSON.stringify(row), /refresh-secret|秘密/);
});

test('a refused permission or another Google account is not connected', async () => {
    const {google, signIn, connect, read} = setup();
    const cookie = await signIn('g1');
    google.scope = 'openid';
    assert.match((await connect(cookie)).back.headers.get('Location'), /calendar=denied/);
    google.scope = 'openid ' + CALENDAR_SCOPE;
    google.sub = 'someone-else';
    assert.match((await connect(cookie)).back.headers.get('Location'), /calendar=other-account/);
    assert.deepEqual(await read(cookie), {connected: false});
});

test('one account never reads the calendar of another', async () => {
    const {google, signIn, connect, read} = setup();
    const [a, b] = [await signIn('g1'), await signIn('g2')];
    google.sub = 'g1';
    await connect(a);
    assert.equal((await read(a)).connected, true);
    assert.equal((await read(b)).connected, false);
});

test('an expired permission is reported once and removed', async () => {
    const {google, signIn, connect, read} = setup();
    const cookie = await signIn('g1');
    await connect(cookie);
    google.grant = false;
    assert.deepEqual(await read(cookie), {connected: false, reason: 'expired'});
    assert.deepEqual(await read(cookie), {connected: false});
});

test('disconnecting and deleting the account both revoke the permission at Google', async () => {
    const {env, google, call, signIn, connect} = setup();
    const cookie = await signIn('g1');
    for (const [path, method] of [['/api/account/calendar', 'DELETE'], ['/api/account/delete', 'POST']]) {
        await connect(cookie);
        google.calls.length = 0;
        assert.equal((await call(path, cookie, method)).status, 200);
        assert.equal(google.calls.find(({url}) => url.pathname === '/revoke').options.body.get('token'), 'refresh-secret');
        assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM calendars').first()).n, 0);
    }
});
