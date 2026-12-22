import test from 'node:test';
import assert from 'node:assert/strict';
import {DONATION_SITES,donationFit,donationHours,loadDonationSites,officialSessions} from '../src/core/donation-sites.js';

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

test('weekdays come only from text that states them', ()=>{
    const open=text=>donationHours(text).weekly?.map(day=>day.length);
    assert.deepEqual(open('周一、二、四、五、六、日 09：00~17：00'),[1,1,0,1,1,1,1]);
    assert.deepEqual(open('9:00-17:00(週日及國定假日不作業)'),[1,1,1,1,1,1,0]);
    for(const text of ['08:00-17:00','週一至週五 09:00-17:00','17:00-09:00(週日及國定假日不作業)','請電洽'])assert.equal(open(text),undefined,text);
    for(const row of DONATION_SITES)assert.deepEqual(donationHours(row.hours.replace('9:00-17:00（','9:00-17:00(')).weekly,row.weekly,row.name);
});
test('the live list is used only when it is complete, and the official page opens on the chosen day',async()=>{
    const row={name:'龍岡捐血室',address:'桃園市中壢區後寮一路188號',phone:'03-4668651',hours:'周一 09:00-17:00'};
    const live=await loadDonationSites(async()=>Response.json({status:'ok',retrievedAt:1,sites:[row]}));
    assert.equal(live.sites[0].district,'中壢區');
    for(const answer of [Response.json({status:'unavailable'}),new Response('x',{status:502}),new Response('<html>')])assert.equal(await loadDonationSites(async()=>answer),null);
    assert.equal(officialSessions('2026-12-24'),'https://www.sc.blood.org.tw/xcevent?DonationDateBegin=2026%2F12%2F24&DonationDateEnd=2026%2F12%2F24');
});
