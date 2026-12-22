import assert from 'node:assert/strict';
import test from 'node:test';
import {accountResponse, WORKSPACE_LIMIT} from '../handler.mjs';
import {memoryD1} from './d1.mjs';

const ORIGIN = 'https://node.test';
const NOW = Date.parse('2026-12-22T10:00:00+08:00');
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function setup() {
    const env = {DB: memoryD1(), GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret'};
    const clock = {now: NOW};
    const call = (path, {cookie = '', method = 'GET', body, headers = {}, fetch} = {}) => {
        const request = new Request(ORIGIN + path, {method, body: body === undefined ? undefined : JSON.stringify(body),
            headers: {Cookie: cookie, ...(method === 'GET' ? {} : {'X-Node-Account': '1', Origin: ORIGIN}), ...headers}});
        return accountResponse(request, env, new URL(request.url), {now: () => clock.now, fetch});
    };
    /** Runs the whole sign-in; `change` edits the claims Google would send. */
    const signIn = async (sub, change = {}, stateOverride) => {
        const begun = await call('/api/auth/google/start');
        const target = new URL(begun.headers.get('Location'));
        const flow = begun.headers.get('Set-Cookie').split(';')[0];
        let sent;
        const fetch = async (url, options) => {
            sent = {url, body: options.body};
            const claims = {iss: 'https://accounts.google.com', aud: 'client', sub, name: '小明', exp: clock.now / 1000 + 3600,
                nonce: target.searchParams.get('nonce'), ...change};
            return Response.json({id_token: `h.${encode(claims)}.s`});
        };
        const back = await call(`/api/auth/google/callback?code=abc&state=${stateOverride ?? target.searchParams.get('state')}`, {cookie: flow, fetch});
        const session = back.headers.getSetCookie().find(value => value.startsWith('__Host-node_session='));
        return {back, target, sent, session, cookie: session?.split(';')[0]};
    };
    return {env, clock, call, signIn};
}
const DATA = {version: 2, profile: {name: '小明'}, events: []};

test('without D1 or Google keys the account service says it is not available', async () => {
    for (const env of [{}, {DB: memoryD1()}, {GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b'}]) {
        const at = path => accountResponse(new Request(ORIGIN + path), env, new URL(ORIGIN + path));
        assert.deepEqual(await (await at('/api/account/session')).json(), {available: false, user: null});
        assert.equal((await at('/api/auth/google/start')).status, 503);
    }
});

test('sign-in uses state, nonce and PKCE and leaves a protected session cookie', async () => {
    const {call, signIn} = setup();
    const {target, sent, back, session, cookie} = await signIn('g1');
    assert.equal(target.origin, 'https://accounts.google.com');
    assert.equal(target.searchParams.get('redirect_uri'), ORIGIN + '/api/auth/google/callback');
    assert.equal(target.searchParams.get('scope'), 'openid profile');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sent.body.get('code_verifier')));
    assert.equal(Buffer.from(digest).toString('base64url'), target.searchParams.get('code_challenge'));
    assert.equal(back.headers.get('Location'), '/#local-account');
    assert.match(session, /Secure; HttpOnly; SameSite=Strict/);
    const {user} = await (await call('/api/account/session', {cookie})).json();
    assert.equal(user.name, '小明');
    assert.deepEqual(Object.keys(user), ['id', 'name']);
});

test('a wrong state, nonce, audience, issuer or expired token never signs in', async () => {
    const {signIn} = setup();
    assert.equal((await signIn('g1', {}, 'other')).cookie, undefined);
    for (const change of [{nonce: 'x'}, {aud: 'x'}, {iss: 'https://evil.test'}, {exp: 1}, {sub: ''}]) {
        const {back, cookie} = await signIn('g1', change);
        assert.equal(cookie, undefined);
        assert.match(back.headers.get('Location'), /login=failed/);
    }
});

test('sessions end at logout and after 30 days', async () => {
    const {call, clock, signIn} = setup();
    const user = async cookie => (await (await call('/api/account/session', {cookie})).json()).user;
    const {cookie} = await signIn('g1');
    await call('/api/account/logout', {cookie, method: 'POST', body: {}});
    assert.equal(await user(cookie), null);
    const second = (await signIn('g1')).cookie;
    clock.now += 31 * 86400000;
    assert.equal(await user(second), null);
    assert.equal((await call('/api/account/workspace', {cookie: second})).status, 401);
});

test('a save on an old revision is refused, so another device is never overwritten silently', async () => {
    const {call, clock, signIn} = setup();
    const {cookie} = await signIn('g1');
    const put = body => call('/api/account/workspace', {cookie, method: 'PUT', body});
    const first = await (await put({base: 0, data: DATA})).json();
    assert.equal((await put({base: 0, data: DATA})).status, 409);
    clock.now += 1000;
    const second = await (await put({base: first.revision, data: {...DATA, events: [1]}})).json();
    assert.ok(second.revision > first.revision);
    assert.equal((await put({base: first.revision, data: DATA})).status, 409);
    const stored = await (await call('/api/account/workspace', {cookie})).json();
    assert.deepEqual(stored.data.events, [1]);
    await call('/api/account/workspace', {cookie, method: 'DELETE'});
    clock.now += 1000;
    assert.ok((await (await put({base: 0, data: DATA})).json()).revision > second.revision, 'numbers are not reused after a delete');
});

test('accounts cannot see each other, and deleting one removes everything it stored', async () => {
    const {env, call, signIn} = setup();
    const [a, b] = [(await signIn('g1')).cookie, (await signIn('g2')).cookie];
    const other = (await signIn('g1')).cookie;
    for (const cookie of [a, b]) await call('/api/account/workspace', {cookie, method: 'PUT', body: {base: 0, data: {...DATA, owner: cookie}}});
    assert.equal((await (await call('/api/account/workspace', {cookie: b})).json()).data.owner, b);
    assert.equal((await call('/api/account/delete', {cookie: a, method: 'POST', body: {}})).status, 200);
    assert.equal((await call('/api/account/workspace', {cookie: other})).status, 401, 'other devices are signed out too');
    for (const table of ['users', 'sessions', 'workspaces']) {
        assert.equal((await env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first()).n, 1, table);
    }
    assert.equal((await (await call('/api/account/workspace', {cookie: b})).json()).data.owner, b);
});

test('cross-site, malformed and oversized writes are refused', async () => {
    const {call, signIn} = setup();
    const {cookie} = await signIn('g1');
    const put = (body, headers) => call('/api/account/workspace', {cookie, method: 'PUT', body, headers});
    assert.equal((await put({base: 0, data: DATA}, {Origin: 'https://evil.test'})).status, 403);
    assert.equal((await put({base: 0, data: DATA}, {'X-Node-Account': ''})).status, 403);
    assert.equal((await put({base: -1, data: DATA})).status, 400);
    assert.equal((await put({base: 0, data: {version: 1}})).status, 400);
    assert.equal((await put({base: 0, data: {...DATA, pad: 'x'.repeat(WORKSPACE_LIMIT)}})).status, 413);
});
