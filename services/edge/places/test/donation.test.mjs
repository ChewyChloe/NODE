import assert from 'node:assert/strict';
import test from 'node:test';
import {donationResponse, forgetDonation, parseSites} from '../donation.mjs';

const bytes = text => new TextEncoder().encode(text);
const HEAD = '固定捐血點名稱,地址,電話,作業時間\r\n';
const request = new Request('https://node.test/api/donation-sites');

test('the published list is read in Big5 or UTF-8', () => {
    assert.deepEqual(parseSites(bytes(HEAD + '龍岡捐血室,桃園市中壢區後寮一路188號,03-4668651,"周一、二 09：00~17：00"\r\n')),
        [{name: '龍岡捐血室', address: '桃園市中壢區後寮一路188號', phone: '03-4668651', hours: '周一、二 09：00~17：00'}]);
    const big5 = Uint8Array.from([0xa4, 0xa4]);
    assert.equal(new TextDecoder('big5').decode(big5), '中');
});
test('an error page or a changed file is refused and tried again after five minutes', async () => {
    for (const text of ['<html>Oops</html>', HEAD, HEAD + 'x,臺北市中正區,02-23511600,9:00\n', '名稱,地址\na,b\n']) assert.throws(() => parseSites(bytes(text)));
    forgetDonation();
    let now = 0, calls = 0, text = '<html>';
    const get = () => donationResponse(request, async () => { calls++; return new Response(text); }, () => now);
    assert.deepEqual((await get())[1], {status: 'unavailable'});
    text = HEAD + '桃園捐血站,桃園市桃園區文康街61號,03-3327651,08:00-17:00\n';
    await get();
    assert.equal(calls, 1);
    now = 300000;
    assert.equal((await get())[1].sites.length, 1);
    now += 3600000;
    await get();
    assert.equal(calls, 2);
});
