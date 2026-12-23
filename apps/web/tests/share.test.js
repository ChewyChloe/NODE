import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {empty} from '../src/local/store.js';
import {storySummary,explorationStyle,storyValues,periodLabel} from '../src/share/story-data.js';
import {validateTemplate,layerValue,resolveSource} from '../src/share/template.js';
import {createSticker,hitTest,moveSticker,pinch,reorder,scaleSticker,rotateSticker,MAX_SCALE} from '../src/share/stickers.js';
import {toTensorData,maskToAlpha,alphaBounds} from '../src/share/cutout.js';

const today='2026-12-08';
const visit=(id,station,date,extra={})=>({id,station,place:'',kind:'visit',date,at:date+'T10:00:00+08:00',origin:'device',...extra});
function workspace(){
    const data=empty();
    data.visits.push(visit('v1','yingge','2026-12-02'),visit('v2','yingge','2026-12-05'),visit('v3','zhongli','2026-12-06'),
        visit('v4','taipei','2026-11-20'),{...visit('m1','yingge','2026-12-03'),kind:'walk',origin:'manual'});
    data.favorites.push({id:'f1',place:'ceramics',status:'wish'},{id:'f2',place:'ceramics-2',status:'visited'});
    data.entries.push({id:'e1',date:'2026-12-05',station:'yingge',place:'',type:'車站',text:'',photo:'',
        memory:{status:'pending',confirmed:true,sharePhoto:false,tips:'',conditions:'',reason:'',minutes:45}});
    data.journeys.push({id:'j1',status:'completed',visitIds:['v1','v2','v3']});
    return data;
}

test('summary counts verified stations, confirmed stay minutes and saved places', () => {
    const month=storySummary(workspace(),'month',today);
    assert.deepEqual(month,{stations:2,stayMinutes:45,savedPlaces:2,periodLabel:'2026 年 12 月・節點 NODE'});
    assert.equal(storySummary(workspace(),'all',today).stations,3);
    const none=empty();
    assert.equal(storySummary(none,'month',today).stayMinutes,null);
    assert.equal(storySummary(none,'month',today).stations,0);
    assert.equal(periodLabel('year',today),'2026 年・節點 NODE');
});

test('demo and manual records never count as checked-in stations', () => {
    const data=empty();
    data.visits.push({...visit('d','taipei','2026-12-01'),origin:'manual',kind:'walk'});
    data.demoVisits.push({...visit('x','zhongli','2026-12-01'),origin:'demo'});
    assert.equal(storySummary(data,'month',today).stations,0);
});

test('style follows the strongest evidence and falls back to the starter style', () => {
    const style=explorationStyle(workspace(),'month',today);
    assert.equal(style.id,'route');
    assert.match(style.reason,/旅程中的定位打卡 3 次/);
    assert.equal(explorationStyle(empty(),'month',today).id,'starter');
    const walker=empty();
    for(const day of ['01','02','03'])walker.visits.push({...visit('w'+day,'yingge','2026-12-'+day),kind:'walk',origin:'manual'});
    assert.equal(explorationStyle(walker,'month',today).id,'walker');
    const none=storyValues(empty(),{period:'month',styleId:'culture',today});
    assert.equal(none.ready,false);
    assert.equal(none.style.id,'none');
    const first=empty();
    first.visits.push(visit('f1','yingge','2026-12-02'));
    const starter=storyValues(first,{period:'month',today});
    assert.equal(starter.ready,true);
    assert.equal(starter.style.id,'starter');
    const chosen=storyValues(workspace(),{period:'month',styleId:'photo',today});
    assert.equal(chosen.style.title,'光影記錄者');
    assert.equal(chosen.automatic.id,'route');
});

test('layout file is valid and every source resolves to data or stays empty', () => {
    const layout=validateTemplate(JSON.parse(readFileSync(new URL('../assets/share/explorer/layout.json',import.meta.url))));
    const values=storyValues(workspace(),{today});
    for(const layer of layout.textLayers){
        const value=layerValue(layer,values);
        assert.notEqual(value,undefined,layer.id);
        if(layer.kind==='metric'&&layer.source!=='fixed')assert.ok(value===null||Number.isInteger(value),layer.id);
    }
    assert.equal(layerValue(layout.textLayers.find(l=>l.id==='tag1'),values),'#順路下車');
    const missing=layerValue(layout.textLayers.find(l=>l.id==='minutes'),{summary:{stayMinutes:null}});
    assert.equal(missing,null);
    assert.equal(resolveSource({a:{b:[1]}},'a.b.0'),1);
    assert.equal(resolveSource({a:{}},'a.constructor'),null);
    assert.throws(()=>validateTemplate({id:'x'}));
});

test('hit testing respects rotation and stacking order', () => {
    const lower=createSticker({id:'a',label:'a',width:200,height:100,x:500,y:500});
    const upper=createSticker({id:'b',label:'b',width:100,height:100,x:500,y:500,rotation:Math.PI/4});
    assert.equal(hitTest([lower,upper],500,500).id,'b');
    assert.equal(hitTest([lower,upper],590,500).id,'a');
    assert.equal(hitTest([lower],500,560),null);
    const tall=createSticker({id:'c',label:'c',width:200,height:20,x:0,y:0,rotation:Math.PI/2});
    assert.equal(hitTest([tall],0,90)?.id,'c');
});

test('gestures move, scale, rotate and stay within limits', () => {
    const s=createSticker({id:'a',label:'a',width:100,height:100});
    assert.deepEqual([moveSticker(s,-2000,5000).x,moveSticker(s,-2000,5000).y],[0,1920]);
    assert.equal(scaleSticker({...s,scale:5},10).scale,MAX_SCALE);
    assert.ok(Math.abs(rotateSticker(s,-Math.PI/2).rotation-Math.PI*1.5)<1e-9);
    const next=pinch(s,[{x:0,y:0},{x:100,y:0}],[{x:10,y:10},{x:10,y:210}]);
    assert.ok(Math.abs(next.scale-2)<1e-9);
    assert.ok(Math.abs(next.rotation-Math.PI/2)<1e-9);
    assert.deepEqual([next.x,next.y],[540-40,760+110]);
    const list=[s,{...s,id:'b'},{...s,id:'c'}];
    assert.deepEqual(reorder(list,'a',1).map(x=>x.id),['b','a','c']);
    assert.equal(reorder(list,'c',1),list);
});

test('cut-out math normalizes input and keeps only the subject', () => {
    const rgba=new Uint8ClampedArray(320*320*4).fill(255);
    const tensor=toTensorData(rgba);
    assert.equal(tensor.length,3*320*320);
    assert.ok(Math.abs(tensor[0]-(1-0.485)/0.229)<1e-5);
    const alpha=maskToAlpha(Float32Array.from([0,0.5,1]));
    assert.deepEqual([...alpha],[0,128,255]);
    const pixels=new Uint8ClampedArray(4*4*4);
    pixels[(1*4+2)*4+3]=200;pixels[(2*4+1)*4+3]=200;
    assert.deepEqual(alphaBounds(pixels,4,4),{x:1,y:1,width:2,height:2});
    assert.equal(alphaBounds(new Uint8ClampedArray(16),2,2),null);
});

test('week period runs Monday to Sunday around today', async () => {
    const {weekRange}=await import('../src/share/story-data.js');
    assert.deepEqual(weekRange('2026-12-08'),['2026-12-07','2026-12-13']);
    assert.deepEqual(weekRange('2026-12-13'),['2026-12-07','2026-12-13']);
    assert.equal(periodLabel('week',today),'12/7–12/13・節點 NODE');
    assert.equal(storySummary(workspace(),'week',today).stations,0);
    const data=workspace();
    data.visits.push(visit('w1','zhongli','2026-12-07'),visit('w2','taipei','2026-12-13'),visit('w3','yingge','2026-12-14'));
    assert.equal(storySummary(data,'week',today).stations,2);
});

test('studio history undoes and redoes snapshots and clears redo on a new edit', async () => {
    const {createHistory}=await import('../src/share/studio-state.js');
    const history=createHistory(2);
    history.record('a');history.record('b');history.record('c');
    assert.equal(history.undo('d'),'c');
    assert.equal(history.undo('c'),'b');
    assert.equal(history.undo('b'),null,'oldest snapshot dropped at the limit');
    assert.equal(history.redo('b'),'c');
    history.record('x');
    assert.equal(history.canRedo,false);
});

test('stored drafts keep only well-formed layers and drop oversized photos', async () => {
    const {parseDraft,serializeDraft,DRAFT_LIMIT}=await import('../src/share/studio-state.js');
    const base={x:1,y:2,scale:1,rotation:0,width:10,height:10};
    const text={...base,id:'t',kind:'text',text:'嗨',fontSize:80,align:'center',color:'#FFFFFF'};
    const asset={...base,id:'s',src:'assets/badge-i1.png'};
    const draft=parseDraft(JSON.stringify({period:'week',stickers:[text,asset,{...asset,id:'bad',src:'https://x/y.png'},{...text,id:'c',color:'red'}]}));
    assert.equal(draft.period,'week');
    assert.deepEqual(draft.stickers.map(s=>s.id),['t','s']);
    assert.equal(parseDraft('{'),null);
    const photo={...base,id:'p',photo:true,src:'data:image/png;base64,'+'A'.repeat(DRAFT_LIMIT)};
    const stored=parseDraft(serializeDraft({period:'month',styleId:'',showText:true,stickers:[asset,photo]}));
    assert.deepEqual(stored.stickers.map(s=>s.id),['s']);
    assert.equal(stored.droppedPhotos,true);
});

test('any six-digit colour is kept, a filled box survives saving, and dark colours are told apart', async () => {
    const {parseDraft,serializeDraft,isDark,TEXT_COLORS}=await import('../src/share/studio-state.js');
    const layer={x:1,y:2,scale:1,rotation:0,width:10,height:10,id:'t',kind:'text',text:'嗨',fontSize:80,align:'left',color:'#12AB9F',boxed:true};
    const back=parseDraft(serializeDraft({period:'month',styleId:'',showText:true,stickers:[layer]})).stickers[0];
    assert.equal(back.color,'#12AB9F');assert.equal(back.boxed,true);
    assert.ok(TEXT_COLORS.length>=15);
    assert.deepEqual(['#111111','#151739','#FFFFFF','#FFE500'].map(isDark),[true,true,false,false]);
});
test('activity dates are short, and show the year only when it matters', async () => {
    const {dateSpan}=await import('../src/core/activity-radar.js');
    assert.equal(dateSpan('2026-10-20','2026-12-31','2026'),'10/20–12/31');
    assert.equal(dateSpan('2026/12/25','2026/12/25','2026'),'12/25');
    assert.equal(dateSpan('2026-10-20','2027-01-05','2026'),'2026/10/20–2027/1/5');
});
