import test from 'node:test';
import assert from 'node:assert/strict';
import {settleClock} from '../src/core/api.js';

test('a phone clock slightly behind the server keeps fresh evidence; a large gap is still refused', ()=>{
    const now=1_000_000_000;
    assert.equal(settleClock({planning:{asOf:now+9000},weather:{retrievedAt:now+120000}},now).planning.asOf,now);
    assert.equal(settleClock({planning:{asOf:now+120001}},now).planning.asOf,now+120001);
    assert.equal(settleClock({planning:{asOf:now-5}},now).planning.asOf,now-5);
    assert.equal(settleClock(null,now),null);
});
