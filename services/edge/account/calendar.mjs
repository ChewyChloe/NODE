// Read-only Google Calendar access. D1 holds only the encrypted refresh token; event contents pass through and are never stored here.
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
const DAYS_AHEAD = 60;
const PAGES = 4;
const DAY = 86400000;

const encode = bytes => btoa(String.fromCharCode(...bytes));
const decode = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));

/** The key comes from a Worker secret, so a copy of the database alone cannot read a calendar. */
async function tokenKey(env) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.GOOGLE_CLIENT_SECRET), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('node-calendar-token')},
        base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
const cipher = (iv, userId) => ({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(userId)});

export async function saveCalendar(env, userId, refreshToken, now) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt(cipher(iv, userId), await tokenKey(env), new TextEncoder().encode(refreshToken)));
    await env.DB.prepare(`INSERT INTO calendars (user_id, token, created_at) VALUES (?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET token = excluded.token, created_at = excluded.created_at`)
        .bind(userId, encode(iv) + '.' + encode(sealed), now).run();
}

/** The stored token, null when none is stored, or undefined when it can no longer be opened (the secret changed). */
async function readToken(env, userId) {
    const row = await env.DB.prepare('SELECT token FROM calendars WHERE user_id = ?').bind(userId).first();
    if (!row) return null;
    try {
        const [iv, sealed] = row.token.split('.').map(decode);
        return new TextDecoder().decode(await crypto.subtle.decrypt(cipher(iv, userId), await tokenKey(env), sealed));
    } catch { return undefined; }
}
const removeRow = (env, userId) => env.DB.prepare('DELETE FROM calendars WHERE user_id = ?').bind(userId).run();

export async function forgetCalendar(env, userId, fetch) {
    const token = await readToken(env, userId);
    await removeRow(env, userId);
    if (!token) return;
    try {
        await fetch('https://oauth2.googleapis.com/revoke', {method: 'POST', body: new URLSearchParams({token}), signal: AbortSignal.timeout(5000)});
    } catch (error) { console.error('calendar revoke failed', error?.message); }
}

/** Only what NODE needs; cancelled, declined and "free" events do not occupy time. */
function reduce(item) {
    if (item.status === 'cancelled' || item.transparency === 'transparent' || typeof item.id !== 'string') return null;
    if (item.attendees?.some(guest => guest.self && guest.responseStatus === 'declined')) return null;
    const allDay = Boolean(item.start?.date);
    const start = allDay ? item.start.date : Date.parse(item.start?.dateTime);
    const end = allDay ? item.end?.date : Date.parse(item.end?.dateTime);
    if (!start || !end) return null;
    const text = value => typeof value === 'string' ? value.trim().slice(0, 200) : '';
    return {id: item.id.slice(0, 280), title: text(item.summary), location: text(item.location), allDay, start, end};
}

export async function calendarEvents(env, userId, {fetch, now}) {
    const refreshToken = await readToken(env, userId);
    if (refreshToken === null) return {connected: false};
    const expired = async () => { await removeRow(env, userId); return {connected: false, reason: 'expired'}; };
    if (refreshToken === undefined) return expired();
    const signal = AbortSignal.timeout(12_000);
    const granted = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', signal, body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: refreshToken, grant_type: 'refresh_token'})});
    const access = await granted.json().catch(() => ({}));
    if (access.error === 'invalid_grant') return expired();
    if (!granted.ok || !access.access_token) throw new Error('calendar token ' + granted.status);
    const from = now - DAY, until = now + DAYS_AHEAD * DAY;
    const events = [];
    let pageToken;
    for (let page = 0; page < PAGES; page++) {
        const query = new URLSearchParams({singleEvents: 'true', orderBy: 'startTime', maxResults: '100', timeZone: 'Asia/Taipei',
            timeMin: new Date(from).toISOString(), timeMax: new Date(until).toISOString(),
            fields: 'nextPageToken,items(id,status,summary,location,start,end,transparency,attendees(self,responseStatus))',
            ...(pageToken ? {pageToken} : {})});
        const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + query,
            {headers: {Authorization: 'Bearer ' + access.access_token}, signal});
        if (!response.ok) throw new Error('calendar events ' + response.status);
        const body = await response.json();
        events.push(...(body.items ?? []).map(reduce).filter(Boolean));
        pageToken = body.nextPageToken;
        if (!pageToken) break;
    }
    return {connected: true, from, until, complete: !pageToken, events};
}
