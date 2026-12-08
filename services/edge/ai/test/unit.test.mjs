import test from 'node:test';
import assert from 'node:assert/strict';
import {aiResponse, addsNumbers, notice, poster, explain, windowStory, intent, allow} from '../handler.mjs';

const env = {ANTHROPIC_API_KEY: 'test-key'};
const fake = result => async () => structuredClone(result);
const request = (path, body, headers = {}) => new Request('https://node.test' + path, {method: 'POST',
    headers: {'content-type': 'application/json', 'x-node-ai': '1', ...headers}, body: JSON.stringify(body)});
const send = (path, body, environment, caller, headers) =>
    aiResponse(request(path, body, headers), environment, new URL('https://node.test' + path), caller);

test('status reports Claude only when a key is set', async () => {
    const url = new URL('https://node.test/api/companion/status');
    assert.deepEqual(await aiResponse(new Request(url), {}, url), [200, {available: false, provider: null}]);
    assert.deepEqual(await aiResponse(new Request(url), env, url), [200, {available: true, provider: 'claude'}]);
});

test('requests need the app header, JSON, consent and a key', async () => {
    const caller = () => fake({text: 'x'});
    assert.equal((await send('/api/ai/explain', {consent: true}, {}, caller))[0], 503);
    assert.equal((await send('/api/ai/explain', {consent: true}, env, caller, {'x-node-ai': ''}))[0], 403);
    assert.deepEqual(await send('/api/ai/explain', {title: 'a', facts: ['b']}, env, caller), [400, {error: 'consent-required'}]);
    const url = new URL('https://node.test/api/ai/explain');
    assert.equal((await aiResponse(new Request(url), env, url, caller))[0], 405);
});

test('notice keeps only quotes that are really in the text', async () => {
    const text = '各位朋友：本店 12/9（二）因設備維修臨時公休一天，12/10 照常營業。';
    const result = await notice(fake({kind: 'temporary-closure', appliesFrom: '2026-12-09', appliesThrough: '2026-12-09',
        branch: null, hoursText: null, quotes: ['本店 12/9（二）因設備維修臨時公休一天', '明天全館八折']}), {text, published: '2026-12-08'});
    assert.equal(result.kind, 'temporary-closure');
    assert.deepEqual(result.quotes, ['本店 12/9（二）因設備維修臨時公休一天']);
    assert.equal(result.unverifiedQuotes, 1);
    assert.equal(result.evidence, 'quoted');
});

test('notice drops bad dates and reversed ranges, and image-only has no verified quotes', async () => {
    const result = await notice(fake({kind: 'special-hours', appliesFrom: '2026-12-20', appliesThrough: '2026-12-01',
        branch: null, hoursText: null, quotes: ['x']}), {image: 'data:image/jpeg;base64,AAAA'});
    assert.equal(result.appliesThrough, null);
    assert.equal(result.evidence, 'image-only');
    assert.deepEqual(result.quotes, []);
    const bad = await notice(fake({kind: 'none', appliesFrom: 'tomorrow', appliesThrough: null, branch: null, hoursText: null, quotes: []}), {text: '公告'});
    assert.equal(bad.appliesFrom, null);
    await assert.rejects(notice(fake({kind: 'party'}), {text: 'a'}), /invalid-output/);
});

test('poster validates every field', async () => {
    const result = await poster(fake({title: ' 陶藝市集 ', startDate: '2026-12-12', endDate: '2026-13-40', startTime: '10:00',
        endTime: '25:00', venue: '鶯歌老街', fee: '免費', registration: 'maybe', organizer: null, unreadable: []}),
    {image: 'data:image/png;base64,AAAA', today: '2026-12-08'});
    assert.equal(result.title, '陶藝市集');
    assert.equal(result.endDate, null);
    assert.equal(result.endTime, null);
    assert.equal(result.registration, 'unknown');
    await assert.rejects(poster(fake({}), {image: 'https://example.com/a.png'}), /image-required/);
});

test('explanations may not add numbers that are not in the facts', async () => {
    assert.equal(addsNumbers('步行 5 分鐘即可抵達', ['步行約 5 分鐘']), false);
    assert.equal(addsNumbers('只要 45 分鐘', ['已通過抵達期限檢查']), true);
    const ok = await explain(fake({text: '這裡符合你喜歡的書店，也已通過抵達期限檢查。'}), {title: '書店', facts: ['符合興趣：書店', '已通過抵達期限檢查']});
    assert.match(ok.text, /書店/);
    await assert.rejects(explain(fake({text: '可以參觀 45 分鐘。'}), {title: '書店', facts: ['已通過抵達期限檢查']}), /unsupported-claim/);
});

test('window stories respect length and source numbers', async () => {
    const source = '鶯歌陶瓷博物館於 2000 年開館，介紹臺灣陶瓷歷史。';
    const ok = await windowStory(fake({text: '窗外的鶯歌，有一座 2000 年開館的陶瓷博物館。'}), {seconds: 30, source, station: '鶯歌', place: '陶博館'});
    assert.equal(ok.seconds, 30);
    await assert.rejects(windowStory(fake({text: '它建於 1990 年。'}), {seconds: 30, source, station: '鶯歌', place: '陶博館'}), /unsupported-claim/);
    await assert.rejects(windowStory(fake({text: 'x'}), {seconds: 45, source}), /empty/);
});

test('intent clamps numbers and de-duplicates interests', async () => {
    const result = await intent(fake({kind: 'explore', minutes: 5000, maxWalkMeters: 500, maxFare: null, indoor: true, novel: false,
        free: false, running: false, explicitDeadline: false, query: null, interests: ['書店', '書店']}), {text: '想去書店'});
    assert.equal(result.intent.minutes, null);
    assert.deepEqual(result.intent.interests, ['書店']);
});

test('rate limit caps calls per minute', () => {
    const start = 1e12;
    let granted = 0;
    for (let i = 0; i < 30; i++) if (allow(start + i, 20)) granted++;
    assert.equal(granted, 20);
    assert.equal(allow(start + 61_000, 20), true);
});

test('model errors become safe responses', async () => {
    const broken = () => async () => { throw new Error('boom'); };
    const [status, body] = await send('/api/ai/explain', {consent: true, title: 'a', facts: ['b']}, env, broken);
    assert.equal(status, 502);
    assert.deepEqual(body, {error: 'ai-unavailable'});
});
