// Trips planned with friends, stored in D1. Nobody has to sign in: joining gives a device its own random key.
// Friends see a nickname, one free period and a vote. Calendars, positions and origins never reach this service.
import {GROUP_LIMITS as LIMIT, MEETING_STATIONS} from '../../../apps/web/src/core/group-rules.js';

const PREFIX = '/api/groups';
const DAY = 86400000;
const BODY_LIMIT = 4000;
const HOURLY_GROUPS = 200;
const stations = new Set(MEETING_STATIONS.map(([id]) => id));

const SCHEMA = [
    `CREATE TABLE IF NOT EXISTS trip_groups (id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, invite_hash TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS trip_members (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, token_hash TEXT NOT NULL, owner INTEGER NOT NULL,
        name TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, vote TEXT, joined_at INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS trip_members_group ON trip_members (group_id)`,
    `CREATE TABLE IF NOT EXISTS trip_options (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, member_id TEXT NOT NULL, station TEXT NOT NULL, note TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS trip_options_group ON trip_options (group_id)`
];
const prepared = new WeakMap();
function ready(db) {
    if (!prepared.has(db)) {
        prepared.set(db, db.batch(SCHEMA.map(sql => db.prepare(sql))).catch(error => { prepared.delete(db); throw error; }));
    }
    return prepared.get(db);
}

export const isGroupPath = path => path === PREFIX || path.startsWith(PREFIX + '/');

const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = size => base64url(crypto.getRandomValues(new Uint8Array(size)));
const sha256 = async text => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const dayOf = time => new Date(time + 8 * 3600000).toISOString().slice(0, 10);

const json = (body, status = 200) => new Response(JSON.stringify(body), {status,
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
class Refusal extends Error {
    constructor(status, reason) { super(reason); this.status = status; }
}
const refuse = (status, reason) => { throw new Refusal(status, reason); };

async function readBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request.body ?? []) {
        size += chunk.byteLength;
        if (size > BODY_LIMIT) refuse(413, 'too-large');
        chunks.push(chunk);
    }
    try {
        const value = JSON.parse(await new Blob(chunks).text());
        if (value && typeof value === 'object') return value;
    } catch { /* refused below */ }
    return refuse(400, 'json');
}

/** One line of plain text: control and invisible direction characters are dropped. */
function line(value, max, required) {
    const text = typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim() : '';
    if (text.length > max || (required && !text)) refuse(400, 'text');
    return text;
}
function period(body) {
    const good = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    if (!good(body.start) || !good(body.end) || body.start >= body.end) refuse(400, 'time');
    return [body.start, body.end];
}

// Per isolate only: slows guessing and flooding from one address, next to 128-bit invite codes.
const seen = new Map();
function slowDown(request, now) {
    const who = request.headers.get('CF-Connecting-IP') ?? 'local';
    const recent = (seen.get(who) ?? []).filter(at => now - at < 60000);
    if (recent.length >= 12) refuse(429, 'busy');
    if (seen.size > 2000) seen.clear();
    seen.set(who, [...recent, now]);
}

const removeGroup = (db, id) => db.batch(['trip_options WHERE group_id', 'trip_members WHERE group_id', 'trip_groups WHERE id']
    .map(target => db.prepare(`DELETE FROM ${target} = ?`).bind(id)));

/** A group is gone seven days after its date, whether or not the clean-up has run. */
async function findGroup(db, id, now) {
    const group = await db.prepare('SELECT id, title, date, invite_hash FROM trip_groups WHERE id = ?').bind(id).first();
    if (group && group.date >= dayOf(now - LIMIT.keepDays * DAY)) return group;
    if (group) await removeGroup(db, id);
    return refuse(404, 'gone');
}
async function invited(db, id, code, now) {
    const group = await findGroup(db, id, now);
    if (typeof code !== 'string' || await sha256(code) !== group.invite_hash) refuse(404, 'gone');
    return group;
}
async function memberOf(request, db, id) {
    const key = request.headers.get('X-Node-Member') ?? '';
    const member = key && await db.prepare('SELECT id, owner FROM trip_members WHERE group_id = ? AND token_hash = ?').bind(id, await sha256(key)).first();
    return member || refuse(403, 'not-member');
}

async function view(db, group, member) {
    const {results: members} = await db.prepare('SELECT id, name, starts, ends, vote, owner FROM trip_members WHERE group_id = ? ORDER BY owner DESC, joined_at, id').bind(group.id).all();
    const {results: options} = await db.prepare('SELECT id, station, note, member_id FROM trip_options WHERE group_id = ? ORDER BY created_at, id').bind(group.id).all();
    return {id: group.id, title: group.title, date: group.date, me: member.id, owner: Boolean(member.owner),
        members: members.map(row => ({id: row.id, name: row.name, start: row.starts, end: row.ends, vote: row.vote, owner: Boolean(row.owner)})),
        options: options.map(row => ({id: row.id, station: row.station, note: row.note, canRemove: Boolean(member.owner) || row.member_id === member.id}))};
}

async function addMember(db, group, body, owner, now) {
    const name = line(body.name, LIMIT.name, true);
    const [start, end] = period(body);
    const member = {id: random(9), owner};
    const key = random(24);
    const added = await db.prepare(`INSERT INTO trip_members (id, group_id, token_hash, owner, name, starts, ends, vote, joined_at)
        SELECT ?, ?, ?, ?, ?, ?, ?, NULL, ? WHERE (SELECT COUNT(*) FROM trip_members WHERE group_id = ?) < ?`)
        .bind(member.id, group.id, await sha256(key), owner ? 1 : 0, name, start, end, now, group.id, LIMIT.members).run();
    if (added.meta.changes !== 1) refuse(409, 'full');
    return {key, group: await view(db, group, member)};
}

async function create(db, body, now) {
    const today = dayOf(now);
    if (typeof body.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(body.date) || body.date < today || body.date > dayOf(now + LIMIT.daysAhead * DAY) ||
        Number.isNaN(Date.parse(body.date)) || new Date(body.date).toISOString().slice(0, 10) !== body.date) refuse(400, 'date');
    const title = line(body.title, LIMIT.title, false) || '一起探索';
    line(body.name, LIMIT.name, true);
    period(body);
    const old = dayOf(now - LIMIT.keepDays * DAY);
    await db.batch([
        db.prepare('DELETE FROM trip_options WHERE group_id IN (SELECT id FROM trip_groups WHERE date < ?)').bind(old),
        db.prepare('DELETE FROM trip_members WHERE group_id IN (SELECT id FROM trip_groups WHERE date < ?)').bind(old),
        db.prepare('DELETE FROM trip_groups WHERE date < ?').bind(old)
    ]);
    const invite = random(16);
    const group = {id: random(9), title, date: body.date};
    const made = await db.prepare(`INSERT INTO trip_groups (id, title, date, invite_hash, created_at)
        SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM trip_groups WHERE created_at > ?) < ?`)
        .bind(group.id, title, group.date, await sha256(invite), now, now - 3600000, HOURLY_GROUPS).run();
    if (made.meta.changes !== 1) refuse(429, 'busy');
    return {invite, ...await addMember(db, group, body, true, now)};
}

async function route(request, db, path, now) {
    const {method} = request;
    const [id, part, item] = path.slice(PREFIX.length + 1).split('/');
    if (!id) {
        if (method !== 'POST') refuse(405, 'method');
        slowDown(request, now);
        return create(db, await readBody(request), now);
    }
    if (method === 'POST' && ['preview', 'join'].includes(part)) {
        slowDown(request, now);
        const body = await readBody(request);
        const group = await invited(db, id, body.invite, now);
        if (part === 'join') return addMember(db, group, body, false, now);
        const {results} = await db.prepare('SELECT name FROM trip_members WHERE group_id = ? ORDER BY owner DESC, joined_at').bind(id).all();
        return {title: group.title, date: group.date, host: results[0]?.name ?? '', count: results.length};
    }
    const group = await findGroup(db, id, now);
    const member = await memberOf(request, db, id);
    const current = () => view(db, group, member);
    if (!part && method === 'GET') return current();
    if (part === 'me' && method === 'PUT') {
        const body = await readBody(request);
        const [start, end] = period(body);
        await db.prepare('UPDATE trip_members SET name = ?, starts = ?, ends = ? WHERE id = ?').bind(line(body.name, LIMIT.name, true), start, end, member.id).run();
        return current();
    }
    if (part === 'me' && method === 'DELETE') {
        if (member.owner) await removeGroup(db, id);
        else await db.prepare('DELETE FROM trip_members WHERE id = ?').bind(member.id).run();
        return {left: true};
    }
    if (part === 'vote' && method === 'PUT') {
        const {option} = await readBody(request);
        if (option !== null && typeof option !== 'string') refuse(400, 'option');
        if (option !== null && !await db.prepare('SELECT id FROM trip_options WHERE id = ? AND group_id = ?').bind(option, id).first()) refuse(400, 'option');
        await db.prepare('UPDATE trip_members SET vote = ? WHERE id = ?').bind(option, member.id).run();
        return current();
    }
    if (part === 'options' && method === 'POST') {
        const body = await readBody(request);
        if (!stations.has(body.station)) refuse(400, 'station');
        const added = await db.prepare(`INSERT INTO trip_options (id, group_id, member_id, station, note, created_at)
            SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM trip_options WHERE group_id = ?) < ?`)
            .bind(random(9), id, member.id, body.station, line(body.note, LIMIT.note, false), now, id, LIMIT.options).run();
        if (added.meta.changes !== 1) refuse(409, 'full');
        return current();
    }
    if (part === 'options' && item && method === 'DELETE') {
        const gone = await db.prepare('DELETE FROM trip_options WHERE id = ? AND group_id = ? AND (member_id = ? OR ? = 1)').bind(item, id, member.id, member.owner).run();
        if (gone.meta.changes === 1) await db.prepare('UPDATE trip_members SET vote = NULL WHERE group_id = ? AND vote = ?').bind(id, item).run();
        return current();
    }
    // The person who started the trip can take someone out; the link changes too, so the old one no longer opens it.
    const renew = async () => {
        const invite = random(16);
        await db.prepare('UPDATE trip_groups SET invite_hash = ? WHERE id = ?').bind(await sha256(invite), id).run();
        return invite;
    };
    if (part === 'invite' && method === 'POST') return member.owner ? {invite: await renew()} : refuse(403, 'not-owner');
    if (part === 'members' && item && method === 'DELETE') {
        if (!member.owner || item === member.id) refuse(403, 'not-owner');
        const invite = await renew();
        await db.prepare('DELETE FROM trip_members WHERE id = ? AND group_id = ?').bind(item, id).run();
        return {invite, group: await current()};
    }
    return refuse(404, 'not-found');
}

export async function groupResponse(request, env, url, {now = Date.now} = {}) {
    if (!env.DB) return json({error: 'not-configured'}, 503);
    try {
        await ready(env.DB);
        return json(await route(request, env.DB, url.pathname, now()));
    } catch (error) {
        if (error instanceof Refusal) return json({error: error.message}, error.status);
        throw error;
    }
}
