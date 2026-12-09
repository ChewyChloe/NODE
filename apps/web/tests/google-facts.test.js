import {test} from 'node:test';
import assert from 'node:assert/strict';
import {googleFactLines} from '../src/core/google-facts.js';

const ok={status:'ok',source:'google-maps',retrievedAt:'2026-12-09T01:07:48+00:00',
    walk:{meters:795,seconds:632,from:'yingge'},placeUrl:'https://maps.google.com/maps?cid=1'};

test('Google facts show walk, Taipei retrieval time and hours link only',()=>{
    const lines=googleFactLines(ok,'鶯歌車站');
    assert.equal(lines.walk,'從鶯歌車站步行約 11 分・795 公尺');
    assert.match(lines.credit,/^資料來自 Google 地圖・取得於 12\/9 09:07$/);
    assert.equal(lines.url,'https://maps.google.com/maps?cid=1');
});

test('Google facts hide missing, unmatched or malformed answers',()=>{
    for(const result of [null,{status:'unavailable'},{status:'unmatched'},{status:'unconfigured'},{...ok,retrievedAt:'later'}])
        assert.equal(googleFactLines(result,'鶯歌車站'),null);
    const noWalk=googleFactLines({...ok,walk:{meters:0,seconds:10},placeUrl:'javascript:alert(1)'},'鶯歌車站');
    assert.equal(noWalk.walk,null);
    assert.equal(noWalk.url,null);
});
