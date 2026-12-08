import assert from 'node:assert/strict';
import test from 'node:test';
import {priceResponse, readPrice, restaurants} from '../price.mjs';

const id = [...restaurants.keys()][0];
const place = restaurants.get(id);
const google = (over = {}) => ({places: [{displayName: {text: place.name}, location: {latitude: place.lat, longitude: place.lon},
    priceLevel: 'PRICE_LEVEL_MODERATE', priceRange: {startPrice: {currencyCode: 'TWD', units: '200'}, endPrice: {currencyCode: 'TWD', units: '400'}},
    googleMapsUri: 'https://maps.google.com/?cid=1', ...over}]});
const ask = (path, env, fetcher) => priceResponse(new Request('https://n.test' + path), env, new URL('https://n.test' + path), fetcher);

test('reads level and per-person range only for a match at the expected spot', () => {
    const read = readPrice(google(), place, 9);
    assert.deepEqual([read.found, read.level, read.range, read.source], [true, 2, {from: 200, to: 400}, 'Google 地圖']);
    assert.equal(readPrice(google({location: {latitude: place.lat + 0.01, longitude: place.lon}}), place, 9).found, false);
    const odd = readPrice(google({priceLevel: 'SOMETHING', priceRange: {startPrice: {currencyCode: 'USD', units: '5'}}}), place, 9);
    assert.deepEqual([odd.level, odd.range], [null, null]);
});

test('no key means no paid call; unknown places and methods are refused', async () => {
    let calls = 0;
    const fetcher = async () => { calls++; return Response.json(google()); };
    assert.deepEqual(await ask('/api/places/price?id=' + id, {}, fetcher), [200, {available: false}]);
    const env = {GOOGLE_PLACES_KEY: 'k'.repeat(30)};
    assert.equal((await ask('/api/places/price?id=ceramics', env, fetcher))[0], 404);
    assert.equal((await priceResponse(new Request('https://n.test/x', {method: 'POST'}), env, new URL('https://n.test/x'), fetcher))[0], 405);
    assert.equal(calls, 0);
    const [status, body] = await ask('/api/places/price?id=' + id, env, fetcher);
    assert.deepEqual([status, body.level], [200, 2]);
    await ask('/api/places/price?id=' + id, env, fetcher);
    assert.equal(calls, 1, 'repeat within ten minutes is served from memory');
});
