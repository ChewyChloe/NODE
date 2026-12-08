import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rideRoute,approachingStation,rankVoices,stationStory,secondsToRead,distanceMeters} from '../src/core/ride-guide.js';

const data=JSON.parse(readFileSync(new URL('../assets/data/local-places.json',import.meta.url)));

test('route runs from boarding to alighting in either direction',()=>{
    assert.deepEqual(rideRoute(data.rail,'banqiao','yingge').map(s=>s.id),['banqiao','fuzhou','shulin','shanjia','yingge']);
    assert.deepEqual(rideRoute(data.rail,'yingge','banqiao').map(s=>s.id),['yingge','shanjia','shulin','fuzhou','banqiao']);
    assert.deepEqual(rideRoute(data.rail,'yingge','yingge'),[]);
    assert.deepEqual(rideRoute(data.rail,'nowhere','yingge'),[]);
});

test('position only moves forward and needs a usable fix',()=>{
    const route=rideRoute(data.rail,'banqiao','yingge');
    const shanjia=route[3];
    const near={lat:shanjia.lat+0.003,lon:shanjia.lon,accuracy:50};
    assert.equal(approachingStation(route,0,near).index,3);
    assert.equal(approachingStation(route,3,near),null,'already there');
    assert.equal(approachingStation(route,0,{...near,accuracy:2000}),null,'rough fix ignored');
    assert.equal(approachingStation(route,0,{lat:25.2,lon:121.6,accuracy:20}),null,'far away');
    assert.ok(distanceMeters(route[0],route[1])>1000);
});

test('voices: Taiwan Chinese only, better quality and offline first',()=>{
    const voices=[
        {name:'Mei-Jia',lang:'zh-TW',localService:true},
        {name:'Google 國語（臺灣）',lang:'zh-TW',localService:false},
        {name:'Mei-Jia (Premium)',lang:'zh-TW',localService:true},
        {name:'Tingting',lang:'zh-CN',localService:true},
        {name:'Samantha',lang:'en-US',localService:true}
    ];
    const ranked=rankVoices(voices);
    assert.deepEqual(ranked.map(row=>row.voice.name),['Mei-Jia (Premium)','Google 國語（臺灣）','Mei-Jia']);
    assert.equal(ranked[1].online,true);
});

test('every corridor station has a sourced story',()=>{
    for(const station of data.rail){
        const story=stationStory(data,station.id);
        assert.ok(story,station.id);
        assert.ok(story.source.startsWith('https://'),station.id);
    }
    const yingge=data.places.filter(p=>p.station==='yingge'&&p.summary).map(p=>p.id);
    assert.equal(stationStory(data,'yingge',yingge.at(-1)).place.id,yingge.at(-1),'asked-for place wins');
    assert.equal(secondsToRead('一二三四五六七八九十一二三四五六七八九十'),5);
});
