import test from 'node:test';
import assert from 'node:assert/strict';
import {HUBS,MOVED,STEP_OF,hubOf,areaOf,resolveRoute,SCREENS} from '../src/core/hubs.js';
import {readFileSync} from 'node:fs';

// The page modules need a browser, so the route lists are read from their source.
const local=readFileSync(new URL('../src/local/session.js',import.meta.url),'utf8');
const localRoutes=[...local.slice(local.indexOf('const sections = {'),local.indexOf('export const localRoutes')).matchAll(/^\s+'([a-z-]+)':\[/gm)].map(match=>match[1]);
const planningRoutes=JSON.parse(readFileSync(new URL('../src/planning/session.js',import.meta.url),'utf8').match(/export const planningRoutes = (\[[^\]]+\])/)[1].replaceAll("'",'"'));

const areas=['home','map','explore','passport','user'];
assert.ok(localRoutes.length>35&&planningRoutes.length>5);
const all=[...areas,...localRoutes,...planningRoutes];

test('every route has one place: a switch, a step under a switch, or a screen it moved into',()=>{
    for(const route of all){
        if(route==='home')continue;
        const landed=resolveRoute(route);
        assert.ok(all.includes(landed),route+' moves to a route that exists');
        assert.ok(hubOf(landed)||STEP_OF[landed],route+' has no place in the app map');
    }
});
test('the app is twelve screens, and no screen has more than five switches',()=>{
    assert.equal(SCREENS.length,12);
    for(const hub of HUBS)assert.ok(hub.tabs.length<=5,hub.id);
    const keys=HUBS.flatMap(hub=>[...hub.tabs.map(([key])=>key),...(hub.steps??[])]);
    assert.equal(new Set(keys).size,keys.length,'a route sits under one switch only');
});
test('moved pages and steps point at real switches, and the bottom bar lights the right area',()=>{
    for(const target of Object.values(MOVED))assert.ok(hubOf(target)&&!hubOf(target).step,target);
    for(const [step,parent] of Object.entries(STEP_OF))assert.ok(parent==='home'||hubOf(parent),step);
    for(const route of all)assert.ok(areas.includes(areaOf(route)),route+' → '+areaOf(route));
    assert.equal(areaOf('core-reminders'),'home');
    assert.equal(areaOf('local-checkin'),'passport');
    assert.equal(areaOf('core-window'),'explore');
    assert.equal(areaOf('local-favorites'),'map');
});
test('a switch that needs a computed trip is offered only with one, or when it is the page being shown',async()=>{
    const {tabOffered}=await import('../src/core/hubs.js');
    const tab=HUBS.find(hub=>hub.id==='explore').tabs.find(([key])=>key==='core-recommend');
    delete globalThis.nodePlanningContext;
    assert.equal(tabOffered(tab,'explore'),false);
    assert.equal(tabOffered(tab,'core-recommend'),true);
    globalThis.nodePlanningContext={trip:{}};
    assert.equal(tabOffered(tab,'explore'),true);
    delete globalThis.nodePlanningContext;
    assert.equal(tabOffered(['map','地圖'],'explore'),true);
});
test('打卡 and 版圖 are no longer pages of their own',()=>{
    assert.equal(resolveRoute('local-checkin'),'passport');
    assert.equal(resolveRoute('core-atlas'),'local-history');
    assert.deepEqual(HUBS.find(hub=>hub.id==='map').tabs.map(([key])=>key),['map','local-favorites']);
});
