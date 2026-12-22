// Optional Google sign-in and one synced workspace per person, stored in D1 (binding DB).
// Google Calendar is a separate, revocable consent; see calendar.mjs.
// Stored: Google's account id, display name, hashed session tokens and the workspace the person chose to upload.
import {CALENDAR_SCOPE, calendarEvents, forgetCalendar, saveCalendar} from './calendar.mjs';

const PREFIX = '/api/account/';
const START = '/api/auth/google/start';
const CALENDAR = '/api/auth/google/calendar';
const CALLBACK = '/api/auth/google/callback';
const SESSION = '__Host-node_session';
const FLOW = '__Host-node_oauth';
const SESSION_DAYS = 30;
const FLOW_SECONDS = 600;
export const WORKSPACE_LIMIT = 1_500_000; // bytes; one D1 value holds at most 2 MB

const SCHEMA = [
    `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
    `CREATE TABLE IF NOT EXISTS workspaces (user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, updated_at INTEGER NOT NULL, data TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS calendars (user_id TEXT PRIMARY KEY, token TEXT NOT NULL, created_at INTEGER NOT NULL)`
];
const prepared = new WeakMap();

/** Creates the tables on first use, so no separate migration step is needed. */
function ready(db) {
    if (!prepared.has(db)) {
        prepared.set(db, db.batch(SCHEMA.map(sql => db.prepare(sql))).catch(error => { prepared.delete(db); throw error; }));
    }
    return prepared.get(db);
}

export const isAccountPath = path => path.startsWith(PREFIX) || [START, CALENDAR, CALLBACK].includes(path);
export const accountConfigured = env => Boolean(env.DB && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async text => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

function cookie(request, name) {
    for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
        const at = part.indexOf('=');
        if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
    }
    return null;
}
const setCookie = (name, value, seconds, sameSite) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=${sameSite}; Max-Age=${seconds}`;

function json(body, status = 200, cookies = []) {
    const headers = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    for (const value of cookies) headers.append('Set-Cookie', value);
    return new Response(JSON.stringify(body), {status, headers});
}
function redirect(location, cookies = []) {
    const headers = new Headers({Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'});
    for (const value of cookies) headers.append('Set-Cookie', value);
    return new Response(null, {status: 302, headers});
}

async function start(env, url, calendar) {
    const [state, nonce, verifier] = [random(), random(), random()];
    const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    target.search = new URLSearchParams({client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + CALLBACK, response_type: 'code',
        scope: calendar ? 'openid ' + CALENDAR_SCOPE : 'openid profile', state, nonce, code_challenge: await sha256(verifier), code_challenge_method: 'S256',
        ...(calendar ? {access_type: 'offline', prompt: 'consent', login_hint: calendar} : {prompt: 'select_account'})});
    // Lax, because Google sends the person back with a cross-site navigation.
    return redirect(target.href, [setCookie(FLOW, [state, nonce, verifier, calendar ? 'calendar' : 'login'].join('.'), FLOW_SECONDS, 'Lax')]);
}

/** The ID token comes straight from Google over TLS, so its claims are checked without fetching signing keys. */
function claims(token, env, nonce, now) {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const body = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), letter => letter.charCodeAt(0))));
    const good = ['https://accounts.google.com', 'accounts.google.com'].includes(body.iss) && body.aud === env.GOOGLE_CLIENT_ID &&
        body.nonce === nonce && body.exp * 1000 > now && typeof body.sub === 'string' && body.sub.length > 0 && body.sub.length <= 255;
    if (!good) throw new Error('id token');
    return body;
}

async function callback(request, env, url, {fetch, now}) {
    const clear = setCookie(FLOW, '', 0, 'Lax');
    const [state, nonce, verifier, kind] = (cookie(request, FLOW) ?? '').split('.');
    const calendar = kind === 'calendar';
    const failed = reason => redirect(calendar ? `/?calendar=${reason}#local-calendar-import` : `/?login=${reason}#local-account`, [clear]);
    if (!state || !nonce || !verifier || url.searchParams.get('state') !== state) return failed('expired');
    const code = url.searchParams.get('code');
    if (!code) return failed('cancelled');
    let who, tokens;
    try {
        const response = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', signal: AbortSignal.timeout(10_000),
            body: new URLSearchParams({code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
                redirect_uri: url.origin + CALLBACK, grant_type: 'authorization_code', code_verifier: verifier})});
        if (!response.ok) throw new Error('token ' + response.status);
        tokens = await response.json();
        who = claims(tokens.id_token, env, nonce, now());
    } catch (error) {
        console.error('google sign-in failed', error?.message);
        return failed('failed');
    }
    if (calendar) {
        // The session cookie is Strict and absent here, so Google's own account id decides whose calendar this is.
        const user = await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?').bind(who.sub).first();
        if (!user) return failed('other-account');
        if (!tokens.refresh_token || !String(tokens.scope ?? '').split(' ').includes(CALENDAR_SCOPE)) return failed('denied');
        await saveCalendar(env, user.id, tokens.refresh_token, now());
        return redirect('/?calendar=connected#local-calendar-import', [clear]);
    }
    const name = (typeof who.name === 'string' && who.name.trim() || '使用者').slice(0, 80);
    const token = random();
    const at = now();
    await env.DB.prepare(`INSERT INTO users (id, google_sub, name, created_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (google_sub) DO UPDATE SET name = excluded.name`).bind(crypto.randomUUID(), who.sub, name, at).run();
    await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(at),
        env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ?, id, ? FROM users WHERE google_sub = ?')
            .bind(await sha256(token), at + SESSION_DAYS * 86400000, who.sub)
    ]);
    return redirect('/#local-account', [clear, setCookie(SESSION, token, SESSION_DAYS * 86400, 'Strict')]);
}

async function currentUser(request, env, now) {
    const token = cookie(request, SESSION);
    if (!token) return null;
    return env.DB.prepare(`SELECT users.id, users.name, users.google_sub FROM sessions JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ? AND sessions.expires_at > ?`).bind(await sha256(token), now()).first();
}

/** Reads at most the limit, whatever Content-Length claims. */
async function readBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request.body ?? []) {
        size += chunk.byteLength;
        if (size > WORKSPACE_LIMIT) return null;
        chunks.push(chunk);
    }
    return new Blob(chunks).text();
}

async function workspace(request, env, user, now) {
    if (request.method === 'GET') {
        const row = await env.DB.prepare('SELECT revision, updated_at, data FROM workspaces WHERE user_id = ?').bind(user.id).first();
        return json(row ? {revision: row.revision, updatedAt: row.updated_at, data: JSON.parse(row.data)} : {revision: 0, updatedAt: null, data: null});
    }
    if (request.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM workspaces WHERE user_id = ?').bind(user.id).run();
        return json({revision: 0});
    }
    if (request.method !== 'PUT') return json({error: 'method'}, 405);
    const text = await readBody(request);
    if (text === null) return json({error: 'too-large'}, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({error: 'json'}, 400); }
    const {base, data} = body ?? {};
    if (!Number.isSafeInteger(base) || base < 0 || data?.version !== 2 || typeof data.profile !== 'object') return json({error: 'data'}, 400);
    const at = now();
    const value = JSON.stringify(data);
    // Revisions follow the clock, so a deleted and re-created copy never repeats an old number.
    const revision = Math.max(at, base + 1);
    const saved = base === 0
        ? await env.DB.prepare('INSERT INTO workspaces (user_id, revision, updated_at, data) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO NOTHING')
            .bind(user.id, revision, at, value).run()
        : await env.DB.prepare('UPDATE workspaces SET revision = ?, updated_at = ?, data = ? WHERE user_id = ? AND revision = ?')
            .bind(revision, at, value, user.id, base).run();
    return saved.meta.changes === 1 ? json({revision, updatedAt: at}) : json({error: 'conflict'}, 409);
}

export async function accountResponse(request, env, url, deps = {}) {
    const fetcher = deps.fetch ?? ((...args) => fetch(...args));
    const now = deps.now ?? Date.now;
    const path = url.pathname;
    if (!accountConfigured(env)) {
        return path === PREFIX + 'session' && request.method === 'GET' ? json({available: false, user: null}) : json({error: 'not configured'}, 503);
    }
    // Other sites cannot send this header without a CORS grant, which this server never gives.
    if (request.method !== 'GET' && (request.headers.get('X-Node-Account') !== '1' || request.headers.get('Origin') !== url.origin)) {
        return json({error: 'origin'}, 403);
    }
    await ready(env.DB);
    if ([START, CALENDAR, CALLBACK].includes(path)) {
        if (request.method !== 'GET') return json({error: 'method'}, 405);
        if (path === CALENDAR) {
            const user = await currentUser(request, env, now);
            return user ? start(env, url, user.google_sub) : redirect('/#local-account');
        }
        return path === START ? start(env, url) : callback(request, env, url, {fetch: fetcher, now});
    }
    const user = await currentUser(request, env, now);
    const route = path.slice(PREFIX.length);
    if (route === 'session' && request.method === 'GET') return json({available: true, user: user ? {id: user.id, name: user.name} : null});
    const signedOut = [setCookie(SESSION, '', 0, 'Strict')];
    if (route === 'logout' && request.method === 'POST') {
        const token = cookie(request, SESSION);
        if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
        return json({}, 200, signedOut);
    }
    if (!['workspace', 'delete', 'calendar'].includes(route)) return json({error: 'not found'}, 404);
    if (!user) return json({error: 'signed-out'}, 401);
    if (route === 'workspace') return workspace(request, env, user, now);
    if (route === 'calendar') {
        if (request.method === 'DELETE') {
            await forgetCalendar(env, user.id, fetcher);
            return json({connected: false});
        }
        return request.method === 'GET' ? json(await calendarEvents(env, user.id, {fetch: fetcher, now: now()})) : json({error: 'method'}, 405);
    }
    if (request.method !== 'POST') return json({error: 'method'}, 405);
    await forgetCalendar(env, user.id, fetcher);
    await env.DB.batch(['workspaces WHERE user_id', 'sessions WHERE user_id', 'users WHERE id']
        .map(target => env.DB.prepare(`DELETE FROM ${target} = ?`).bind(user.id)));
    return json({}, 200, signedOut);
}
