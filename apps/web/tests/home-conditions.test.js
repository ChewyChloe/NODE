import test from 'node:test';
import assert from 'node:assert/strict';
import {conditionText} from '../src/core/home-conditions.js';

const now=Date.parse('2026-12-10T10:00:00+08:00');
const weather={status:'ok',temperature:21.6,precipitation:0,weatherCode:2,observationTime:'2026-12-10T09:45',timezone:'Asia/Taipei'};
const rail={status:'ok',sourceUpdated:now-30000,trains:4,delayed:0,cancelled:0,maxDelayMinutes:0};

test('fresh station status fills both home pills', ()=>{
    const text=conditionText({name:'桃園',weather,rail},now);
    assert.equal(text.weather.label,'22°C 多雲');
    assert.equal(text.rail.label,'準點');
    assert.equal(conditionText({rail:{...rail,delayed:2,maxDelayMinutes:7}},now).rail.label,'誤點 7 分');
    assert.equal(conditionText({rail:{...rail,delayed:1,maxDelayMinutes:3,cancelled:1}},now).rail.label,'有班次停駛');
});

test('stale, failed or malformed data stays 待確認', ()=>{
    assert.equal(conditionText(null,now).weather.label,'待確認');
    assert.equal(conditionText({weather:{...weather,observationTime:'2026-12-10T08:00'}},now).weather.label,'待確認');
    assert.equal(conditionText({rail:{...rail,sourceUpdated:now-600000}},now).rail.label,'待確認');
    assert.equal(conditionText({rail:{...rail,trains:'4'}},now).rail.label,'待確認');
    assert.equal(conditionText({rail:{status:'unavailable'}},now).rail.label,'待確認');
});

test('weather still shows when TDX is not configured', ()=>{
    const text=conditionText({weather,rail:{status:'not-configured'}},now);
    assert.equal(text.weather.label,'22°C 多雲');
    assert.equal(text.rail.label,'待確認');
    assert.match(text.rail.detail,/還沒接上/);
});

test('rail detail reads as plain language with the board time', ()=>{
    const body={name:'桃園車站',rail:{status:'ok',trains:3,delayed:1,cancelled:0,maxDelayMinutes:6,sourceUpdated:now-60000}};
    const text=conditionText(body,now);
    assert.equal(text.rail.label,'誤點 6 分');
    assert.match(text.rail.detail,/^桃園車站接下來 3 班列車，1 班誤點，最多 6 分鐘（\d\d:\d\d 臺鐵即時看板）$/);
});
