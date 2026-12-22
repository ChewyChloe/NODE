import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {placeFacts,placeMeta,sourceNotice,categoryPills,savePlace,formatMeters} from '../src/core/place-facts.js';
import {surroundingPlaces} from '../src/core/local-places.js';

const data=JSON.parse(readFileSync(new URL('../assets/data/local-places.json',import.meta.url)));

test('unverified facts stay 待確認 and are never filled in',()=>{
    const facts=placeFacts({hours:null,price:null});
    assert.deepEqual(facts.map(f=>[f.key,f.confirmed,f.text]),[
        ['hours',false,'營業時間待確認'],['price',false,'價位未確認'],['walk',false,'步行尚未驗證']]);
});

test('checked hours, admission and walking route are shown as recorded',()=>{
    const [point]=surroundingPlaces(data,'yingge').filter(row=>row.id==='ceramics');
    const facts=Object.fromEntries(placeFacts(point).map(f=>[f.key,f]));
    assert.equal(facts.hours.text,'平日 09:30–17:00，假日 09:30–18:00');
    assert.equal(facts.price.text,'門票 80 元');
    assert.equal(facts.walk.text,'步行約 12 分・856 公尺');
    assert.ok(Object.values(facts).every(f=>f.confirmed));
});

test('a numeric price without a checked admission is not shown as a ticket price',()=>{
    const fact=placeFacts({price:80}).find(f=>f.key==='price');
    assert.equal(fact.confirmed,false);
    assert.equal(placeFacts({price:0}).find(f=>f.key==='price').text,'免費');
});

test('every place in the dataset gets three facts and no invented walk',()=>{
    for(const station of [...data.rail,...data.bus])for(const point of surroundingPlaces(data,station.id)){
        const walk=placeFacts(point).find(f=>f.key==='walk');
        assert.equal(walk.confirmed,Boolean(point.walking),point.id);
    }
});

test('meta, distance and the shared source line',()=>{
    assert.equal(placeMeta({type:'咖啡廳',setting:'室內',district:'中壢區'}),'咖啡廳・室內・中壢區');
    assert.equal(placeMeta({type:'公園'}),'公園');
    assert.equal(formatMeters(856),'856 公尺');
    assert.equal(formatMeters(1250),'1.3 公里');
    assert.equal(sourceNotice([{sourceKind:'tourism-open-data'},{sourceKind:'tourism-open-data'}]),'觀光署公開資料');
    assert.equal(sourceNotice([]),'');
});

test('category pills list the types at the station and keep the chosen one',()=>{
    const points=[{type:'咖啡廳'},{type:'展覽'},{type:'咖啡廳'}];
    assert.deepEqual(categoryPills(points),[['','全部'],['咖啡廳','咖啡廳'],['展覽','展覽']]);
    assert.deepEqual(categoryPills(points,'散步')[1],['散步','散步']);
});

test('saving keeps an existing 去過 row instead of resetting it',()=>{
    const rows=[{id:'a',place:'a',status:'visited'}];
    assert.equal(savePlace(rows,'a'),rows);
    assert.deepEqual(savePlace(rows,'b').at(-1),{id:'b',place:'b',status:'wish'});
});

test('sentences that only say "check with the venue" are dropped; clauses with a fact stay',async()=>{
    const {dropHedges,placeIntro}=await import('../src/core/place-facts.js');
    assert.equal(dropHedges('觀光署公開資料收錄，實際開放與費用請以場館或店家公告為準。'),'');
    assert.equal(dropHedges('日治時期的倉庫。具體展出與參觀條件請核對館方。'),'日治時期的倉庫。');
    assert.equal(dropHedges('官方資料已查核；開放時間為例行時段，當日公休與臨時異動仍以場館公告為準。'),'官方資料已查核；開放時間為例行時段。');
    assert.equal(dropHedges('內壢庄沒有單一地點，打卡以內壢車站為準。'),'內壢庄沒有單一地點，打卡以內壢車站為準。');
    assert.equal(placeIntro({summary:'觀光署公開資料收錄，實際開放與費用請以場館或店家公告為準。'}),null);
});
