import test from 'node:test';
import assert from 'node:assert/strict';
import {createRepository,empty,storageKey,validateData} from '../src/local/store.js';
import {eventsInMonth,dayAt,localDay,checkPosition,stations,taskProgress,earnedBadges,collection,newVisit} from '../src/local/domain.js';
import {transition} from '../src/local/companion.js';

const memory = () => {
    const values = new Map();
    return {getItem: key=>values.get(key), setItem:(key,value)=>values.set(key,value)};
};

test('repository persists, migrates and rejects invalid backups before overwriting',()=>{
    const disk=memory();
    const repo=createRepository(disk);
    const data=empty();
    data.profile.name='阿節';
    repo.save(data);
    assert.equal(repo.load().data.profile.name,'阿節');
    assert.throws(()=>repo.import('{"version":20}'),/備份/);
    assert.equal(repo.load().data.profile.name,'阿節');
    assert.equal(validateData({...empty(),version:1}).version,2);
    assert.equal(repo.import(repo.export(data)).profile.name,'阿節');
    assert.equal(repo.clear().profile.name,'');
    disk.setItem(storageKey,'{');
    assert.match(repo.load().error,/無法讀取/);
});
test('quota failures are surfaced',()=>{
    const repo=createRepository({getItem:()=>null,setItem:()=>{throw new Error('quota');}});
    assert.throws(()=>repo.save(empty()),/儲存空間/);
});
test('weekly calendar follows Taipei weekdays and deadline',()=>{
    const rows=eventsInMonth([{id:'a',title:'課程',date:'2026-11-02',time:'13:00',repeat:'weekly',until:'2026-11-16'}],'2026-11');
    assert.deepEqual(rows.map(x=>x.occurrence),['2026-11-02','2026-11-09','2026-11-16']);
    assert.equal(localDay(dayAt('2026-11-30','00:00')),'2026-11-30');
});
test('check-in rejects stale/poor-accuracy/out-of-range and hides demo from collection',()=>{
    const station=stations[1],now=Date.now();
    const pos=(latitude,longitude,accuracy,timestamp=now)=>({coords:{latitude,longitude,accuracy},timestamp});
    assert.equal(checkPosition(pos(station.lat,station.lon,20),station,now),'verified');
    assert.equal(checkPosition(pos(station.lat,station.lon,70),station,now),'accuracy');
    assert.equal(checkPosition(pos(10,100,25),station,now),'distance');
    assert.equal(checkPosition(pos(station.lat,station.lon,20,now-300000),station,now),'invalid');
    const demo=newVisit('yingge','demo',now),real=newVisit('taipei','device',now);
    assert.deepEqual([...collection([demo,real])],['taipei']);
    assert.throws(()=>validateData({...empty(),visits:[demo]}),/備份/);
    assert.equal(taskProgress([demo],localDay(now).slice(0,7)).every(t=>!t.complete),true);
});
test('task conditions differ by station, place and month; stamp reward requires threshold',()=>{
    const now=dayAt('2026-11-30','10:00'),visits=[
        newVisit('taipei','device',now),newVisit('yingge','device',now),
        {kind:'walk',station:'yingge',place:'yingge-walk',date:'2026-11-30',origin:'manual'},
        {kind:'exhibition',station:'yingge',place:'ceramics',date:'2026-10-30',origin:'manual'}
    ];
    const progress = Object.fromEntries(taskProgress(visits,'2026-11').map(t=>[t.id,t]));
    assert.equal(progress.stamps.complete,true);
    assert.equal(progress.walk.complete,true);
    assert.equal(progress.exhibition.complete,false);
    assert.equal(taskProgress(visits,'2026-10').find(x=>x.id==='exhibition').complete,true);
});
test('traffic reminder takes precedence over celebratory animations',()=>{
    assert.equal(transition('task','traffic'),'traffic');
    assert.equal(transition('traffic','stamp'),'traffic');
    assert.equal(transition('traffic','idle'),'idle');
    assert.equal(transition('idle','rain'),'rain');
});

test('badges retain completed monthly periods and exclude demonstration data',()=>{
    const records=[
        {kind:'exhibition',date:'2026-09-10',origin:'manual'},
        {kind:'exhibition',date:'2026-10-10',origin:'manual'},
        {kind:'exhibition',date:'2026-11-10',origin:'demo'}
    ];
    assert.deepEqual(earnedBadges(records).filter(b=>b.id==='exhibition').map(b=>b.earnedMonth),['2026-09','2026-10']);
});

test('eight companion roles share state mapping and never borrow a fallback',async()=>{
    const {roleNames,moodArtwork,resolveCompanion}=await import('../src/local/companion.js');
    const {access}=await import('node:fs/promises');
    assert.equal(Object.keys(roleNames).length,8);
    for(const role of Object.keys(roleNames)){
        for(const mood of Object.keys(moodArtwork)){
            const result=resolveCompanion(role,mood);
            assert.equal(result.role,role);
            assert.match(result.src,new RegExp('/'+role+'/'));
            await access(new URL('../'+result.src,import.meta.url));
        }
        assert.equal(resolveCompanion(role,'rain').status,'MISSING_ASSET');
        assert.equal(resolveCompanion(role,'traffic').motion,undefined);
    }
    assert.equal(resolveCompanion('orange_observer','walking').status,'NEEDS_REVIEW');
    assert.equal(resolveCompanion('orange_observer','walking').pose,'idle');
    for(const [legacy,expected] of [['green','green_explorer'],['pink','pink_traveler'],['sun','yellow_star_companion']]){
        const data=empty();data.profile.role=legacy;
        assert.equal(validateData(data).profile.role,expected);
    }
});

test('passport line stops match the rail list in order',async()=>{
    const {lineStops}=await import('../src/local/domain.js');
    const {readFile}=await import('node:fs/promises');
    const data=JSON.parse(await readFile(new URL('../assets/data/local-places.json',import.meta.url),'utf8'));
    const rail=[...data.rail].sort((a,b)=>a.order-b.order).map(row=>[row.id,row.name.replace(/車站$/,'')]);
    assert.deepEqual(lineStops,rail);
});

test('distance text reads in metres or kilometres', async () => {
    const {distanceText,distanceMeters} = await import('../src/local/domain.js');
    assert.equal(distanceText(64),'約 60 公尺');
    assert.equal(distanceText(2430),'約 2.4 公里');
    const here={coords:{latitude:24.9899,longitude:121.3154}};
    assert.ok(distanceMeters(here,{lat:24.9899,lon:121.3154})<1);
});

test('commute arrival becomes one weekly event per commute day', async () => {
    const {commuteEvents} = await import('../src/core/welcome.js');
    const rows=commuteEvents('國立中央大學','10:00',[1,5],'2026-12-20');
    assert.deepEqual(rows.map(row=>row.date),['2026-12-21','2026-12-25']);
    assert.ok(rows.every(row=>row.repeat==='weekly'&&row.time==='10:00'&&row.location==='國立中央大學'));
    assert.ok(validateData({...empty(),events:rows.map((row,i)=>({id:'e'+i,...row}))}));
});
