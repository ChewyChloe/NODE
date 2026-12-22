import assert from 'node:assert/strict';
import test from 'node:test';
import {createSync,decide,digest,merge,outgoing,withDevicePhotos} from '../src/local/sync.js';
import {empty,validateData} from '../src/local/store.js';

const PHOTO='data:image/png;base64,AAAA';
const entry=(id,extra={})=>({id,date:'2026-12-20',station:'taoyuan',place:'',type:'車站',text:id,photo:'',...extra});
const withEntries=(...entries)=>validateData({...empty(),entries});
const event=id=>({id,title:id,date:'2026-12-23',time:'10:00',repeat:'none',until:''});

/** One account shared by several devices, with the same revision rules as the Worker. */
function cloudAccount(){
    let row=null,clock=1000;
    const request=async(route,{method='GET',body}={})=>{
        if(route==='session')return {user:{id:'u1'}};
        if(method==='GET')return row?structuredClone(row):{revision:0,updatedAt:null,data:null};
        if(method==='DELETE'){row=null;return {};}
        if(body.base!==(row?.revision??0))throw Object.assign(new Error('conflict'),{status:409});
        row={revision:++clock,updatedAt:clock,data:structuredClone(body.data)};
        return row;
    };
    const device=(data=empty())=>{
        const saved=new Map();
        const box={data,storage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)}};
        box.sync=createSync({storage:box.storage,current:()=>box.data,blocked:()=>false,replace:async next=>{box.data=next;},request});
        return box;
    };
    return {device,get row(){return row;}};
}

test('photos, the avatar and demo visits never leave the device',()=>{
    const data=withEntries(entry('a',{photo:PHOTO,photoSource:'camera',photoTime:'2026-12-20T10:00:00+08:00'}));
    data.profile.avatar=PHOTO;
    const sent=outgoing(data);
    assert.doesNotMatch(JSON.stringify(sent),/data:image/);
    validateData(sent);
    assert.deepEqual(withDevicePhotos(sent,data),data);
});

test('decide acts silently only when one side changed',()=>{
    const state={user:'u',revision:5,digest:'old'};
    const run=(over={})=>decide({state,user:'u',local:'old',cloud:{revision:5,digest:'old'},blank:false,...over});
    assert.equal(run(),'same');
    assert.equal(run({local:'new'}),'push');
    assert.equal(run({cloud:{revision:6,digest:'other'}}),'pull');
    assert.equal(run({local:'new',cloud:{revision:6,digest:'other'}}),'ask');
    assert.equal(run({cloud:{revision:0,digest:null}}),'stopped');
    assert.equal(run({state:null,cloud:{revision:0,digest:null}}),'push');
    assert.equal(run({state:null,blank:true,cloud:{revision:6,digest:'other'}}),'pull');
    assert.equal(run({user:'someone-else',cloud:{revision:6,digest:'other'}}),'ask');
});

test('a second device receives the records, and later edits travel both ways',async()=>{
    const cloud=cloudAccount();
    const [a,b]=[cloud.device(withEntries(entry('a',{photo:PHOTO}))),cloud.device()];
    await a.sync.run('u1');
    await b.sync.run('u1');
    assert.deepEqual(b.data.entries.map(row=>row.id),['a']);
    b.data=validateData({...b.data,events:[event('e')]});
    await b.sync.run('u1');
    await a.sync.run('u1');
    assert.equal(a.data.events.length,1);
    assert.equal(a.data.entries[0].photo,PHOTO,'the photo on the first device is kept');
});

test('when both devices changed nothing is overwritten until the person chooses',async()=>{
    const cloud=cloudAccount();
    const [a,b]=[cloud.device(),cloud.device()];
    a.data=withEntries(entry('shared'));
    await a.sync.run('u1');await b.sync.run('u1');
    a.data=withEntries(entry('shared'),entry('from-a'));
    b.data=withEntries(entry('shared'),entry('from-b'));
    await a.sync.run('u1');await b.sync.run('u1');
    assert.equal(b.sync.status,'ask');
    assert.deepEqual(b.data.entries.map(row=>row.id),['shared','from-b']);
    assert.deepEqual(cloud.row.data.entries.map(row=>row.id),['shared','from-a']);
    await b.sync.run('u1','both');
    assert.equal(b.sync.status,'done');
    assert.deepEqual(b.data.entries.map(row=>row.id).sort(),['from-a','from-b','shared']);
    await a.sync.run('u1');
    assert.equal(await digest(a.data),await digest(b.data));
});

test('deleting the account copy stops other devices without touching their records',async()=>{
    const cloud=cloudAccount();
    const [a,b]=[cloud.device(withEntries(entry('a'))),cloud.device()];
    await a.sync.run('u1');await b.sync.run('u1');
    await a.sync.removeCloud();
    await b.sync.run('u1');
    assert.equal(b.sync.enabled(),false);
    assert.equal(b.data.entries.length,1);
    assert.equal(cloud.row,null);
});

test('nothing is sent before sync is turned on, and a failure keeps local records',async()=>{
    let calls=0;
    const storage={getItem:()=>null,setItem(){},removeItem(){}};
    const data=withEntries(entry('a'));
    const sync=createSync({storage,current:()=>data,blocked:()=>false,replace:()=>assert.fail('replaced'),delay:0,
        request:async()=>{calls++;throw new Error('down');}});
    await sync.start();sync.schedule();
    await new Promise(done=>setTimeout(done,5));
    assert.equal(calls,0);
    await sync.run('u1');
    assert.equal(sync.status,'failed');
});

test('merge keeps one favourite per place and this device\'s version of a shared record',()=>{
    const local=validateData({...empty(),entries:[entry('x',{text:'mine'})],favorites:[{id:'1',place:'p',status:'visited'}]});
    const cloud=validateData({...empty(),entries:[entry('x',{text:'theirs'})],favorites:[{id:'2',place:'p',status:'wish'},{id:'3',place:'q',status:'wish'}]});
    const joined=validateData(merge(local,cloud));
    assert.equal(joined.entries[0].text,'mine');
    assert.deepEqual(joined.favorites.map(row=>row.id),['1','3']);
});
