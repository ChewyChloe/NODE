import assert from 'node:assert/strict';
import test from 'node:test';
import {factsResponse, factPlaces} from '../facts.mjs';

const place = factPlaces.get('ceramics');
const found = {places: [{id: 'ChIJtest', location: {latitude: place.lat, longitude: place.lon},
    googleMapsLinks: {placeUrl: 'https://maps.google.com/maps?cid=1'}, attribution: {title: '陶博館 - Google Maps', url: 'https://maps.google.com/maps?cid=1'}}],
    summary: 'Mon-Fri: 9:30AM-5PM'};
const route = {routes: [{distanceMeters: 795, duration: '632s'}]};
const env = {GOOGLE_MAPS_API_KEY: 'k'.repeat(39)};
function maps(replies, sent) {
    return async (url, init) => {
        const body = JSON.parse(init.body);
        sent.push({url, key: init.headers['X-Goog-Api-Key'], ...body.params});
        return Response.json({jsonrpc: '2.0', id: body.id, result: {structuredContent: replies[body.params.name]}});
    };
}
const ask = (id, fetcher, e = env, now = () => Date.parse('2026-12-09T01:00:00Z')) =>
    factsResponse(new Request('https://n.test/api/place-facts?id=' + id), e, new URL('https://n.test/api/place-facts?id=' + id), fetcher, now);

test('walk, link and attribution only; summary prose and hours are dropped', async () => {
    const sent = [];
    const [status, body] = await ask('ceramics', maps({search_places: found, compute_routes: route}, sent));
    assert.equal(status, 200);
    assert.deepEqual(body.walk, {meters: 795, seconds: 632, from: 'yingge'});
    assert.equal(body.retrievedAt, '2026-12-09T01:00:00+00:00');
    assert.equal(body.placeUrl, 'https://maps.google.com/maps?cid=1');
    assert.ok(!JSON.stringify(body).includes('9:30'));
    assert.equal(sent[0].url, 'https://mapstools.googleapis.com/mcp');
    assert.ok(!sent[0].arguments.includeExtendedDetails);
    assert.deepEqual(sent[1].arguments.destination, {placeId: 'ChIJtest'});
    await ask('ceramics', maps({search_places: found, compute_routes: route}, sent));
    assert.equal(sent.length, 2, 'repeat is served from memory');
});

test('no key, unknown place, far match and errors show nothing', async () => {
    const sent = [];
    const fetcher = maps({search_places: found, compute_routes: route}, sent);
    assert.deepEqual(await ask('ceramics', fetcher, {}), [200, {status: 'unconfigured', seen: [], reason: 'missing'}]);
    assert.deepEqual((await ask('ceramics', fetcher, {GOOGLE_MAPS_KEY: 'x'}))[1].seen, ['GOOGLE_MAPS_KEY']);
    assert.equal((await ask('nope', fetcher))[0], 404);
    assert.equal(sent.length, 0);
    const far = {places: [{...found.places[0], location: {latitude: 25.2, longitude: 121.6}}]};
    assert.deepEqual(await ask('ximen', maps({search_places: far}, [])), [200, {status: 'unmatched'}]);
    const broken = async () => Response.json({result: {isError: true}});
    const id = [...factPlaces.keys()].find(key => !['ceramics', 'ximen'].includes(key));
    assert.deepEqual(await ask(id, broken), [200, {status: 'unavailable'}]);
});
