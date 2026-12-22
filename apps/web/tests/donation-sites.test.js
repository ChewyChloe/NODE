import test from 'node:test';
import assert from 'node:assert/strict';
import {DONATION_SITES,donationFit} from '../src/core/donation-sites.js';

const at=text=>Date.parse(text+'+08:00');
const site=id=>DONATION_SITES.find(row=>row.id===id);

test('a donation stop fits only when the whole reserved time is inside opening hours and the gap', ()=>{
    const tuesday={freeFrom:at('2026-12-22T13:00'),deadline:at('2026-12-22T16:00')};
    assert.equal(donationFit(site('longgang'),tuesday,90).fits,true);
    assert.equal(donationFit(site('longgang'),{...tuesday,deadline:at('2026-12-22T14:00')},90).fits,false);
    assert.equal(donationFit(site('longgang'),{freeFrom:at('2026-12-22T16:00'),deadline:at('2026-12-22T20:00')},90).fits,false);
    assert.equal(donationFit(site('longgang'),{freeFrom:at('2026-12-23T10:00'),deadline:at('2026-12-23T16:00')},90).text,'今天不作業');
});

test('missing weekdays, holidays and missing gaps are never reported as a fit', ()=>{
    const window={freeFrom:at('2026-12-22T09:00'),deadline:at('2026-12-22T16:00')};
    assert.equal(donationFit(site('zhongli'),window,60).fits,null);
    assert.equal(donationFit(site('longgang'),window,60,true).fits,null);
    assert.equal(donationFit(site('longgang'),null,60).fits,null);
});
