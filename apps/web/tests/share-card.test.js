import assert from 'node:assert/strict';
import test from 'node:test';
import {empty} from '../src/local/store.js';
import {buildCard,applyEdits,cardFacts} from '../src/share/card-layers.js';

const visit=(id,station,date,extra={})=>({id,station,place:'',kind:'visit',date,at:date+'T10:00:00+08:00',origin:'device',...extra});
function data(){
    const d=empty();
    d.visits.push(visit('v1','zhongli','2026-12-02'),visit('v2','yingge','2026-12-05',{place:'ceramics'}),visit('v3','taipei','2026-12-07'));
    return d;
}

for(const template of ['route','zine'])for(const format of ['story','square'])
test(`${template} ${format}: text and pictures are separate layers`,()=>{
    const card=buildCard({template,format,kind:'month',data:data(),day:'2026-12-08',stationId:'yingge'});
    assert.equal(card.height,format==='story'?1920:1080);
    const ids=card.layers.map(l=>l.id);
    assert.equal(new Set(ids).size,ids.length,'layer ids are unique');
    for(const layer of card.layers){
        if(layer.type==='image'||layer.type==='sticker')assert.equal(layer.text,undefined,'no text baked into '+layer.id);
        if(layer.type==='text')assert.equal(typeof layer.text,'string');
    }
    assert.ok(card.layers.some(l=>l.type==='text'));
    assert.ok(card.layers.some(l=>l.type==='image'&&l.slot));
});

test('generated numbers come from the records, demo visits never count',()=>{
    const d=data();
    d.visits.push({...visit('x','taipei','2026-12-08'),origin:'demo'});
    const f=cardFacts(d,{day:'2026-12-08',stationId:'yingge'});
    assert.equal(f.todayCount,0);
    assert.equal(f.monthCount,3);
    const card=buildCard({template:'route',format:'story',kind:'month',data:d,day:'2026-12-08',stationId:'yingge'});
    const text=card.layers.filter(l=>l.type==='text').map(l=>l.text);
    assert.ok(text.includes('3 筆探索紀錄'));
    assert.ok(text.includes('0 筆探索紀錄'));
    assert.ok(text.includes('在這一站留下了足跡'));
});

test('a station never checked in is not shown as visited',()=>{
    const d=empty();
    const card=buildCard({template:'route',format:'story',kind:'station',data:d,day:'2026-12-08',stationId:'yingge'});
    const text=card.layers.filter(l=>l.type==='text').map(l=>l.text);
    assert.ok(text.includes('這一站還沒打卡'));
    assert.ok(!card.layers.some(l=>l.id==='stamp'));
});

test('edits and added layers stay apart from generated layers',()=>{
    const card=buildCard({template:'zine',format:'story',kind:'month',data:data(),day:'2026-12-08',stationId:'yingge'});
    const added=[{id:'add-text-1',type:'text',group:'text',text:'和朋友一起',x:10,y:10,size:40,weight:800,color:'#000',align:'left',font:'sans',rot:0}];
    const out=applyEdits(card.layers,{'zine-title':{text:'我的標題'},'img-hero':{hidden:true}},added);
    assert.equal(out.find(l=>l.id==='zine-title').text,'我的標題');
    assert.equal(out.find(l=>l.id==='img-hero').hidden,true);
    assert.equal(out.at(-1).text,'和朋友一起');
    assert.notEqual(card.layers.find(l=>l.id==='zine-title').text,'我的標題','generated layers are not mutated');
});
