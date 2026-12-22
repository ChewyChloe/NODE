import test from 'node:test';
import assert from 'node:assert/strict';
import {forgetGroup,groupRequest,inviteLink,myGroups,readInvite,saveGroup,sharedTime,suggestedTime} from '../src/core/group-online.js';

const event=(date,time,endTime,more={})=>({id:date+time,title:'x',date,time,endTime,repeat:'none',until:'',...more});

test('an invite link carries its code after # and nothing else is read as one',()=>{
    const link=inviteLink('abcdefgh1234','A_b-'.repeat(5),'https://node.test');
    assert.equal(new URL(link).pathname+new URL(link).search,'/');
    assert.deepEqual(readInvite(new URL(link).hash),{id:'abcdefgh1234',invite:'A_b-'.repeat(5)});
    for(const hash of ['','#core-group','#join-abc','#join-abcdefgh1234.<script>aaaaaaaaaaa'])assert.equal(readInvite(hash),null);
});
test('shared time needs two people and a real overlap',()=>{
    const row=(start,end)=>({start,end});
    assert.equal(sharedTime([row('10:00','16:00')]),null);
    assert.deepEqual(sharedTime([row('10:00','16:00'),row('12:30','18:00')]),{start:'12:30',end:'16:00',minutes:210});
    assert.equal(sharedTime([row('10:00','12:00'),row('12:00','18:00')]),null);
});
test('the suggested time avoids that day\'s events, weekly classes included',()=>{
    const events=[event('2026-12-18','10:00','12:00',{repeat:'weekly'}),event('2026-12-25','15:00','16:00'),event('2026-12-24','13:00','20:00')];
    assert.deepEqual(suggestedTime(events,'2026-12-25'),{start:'16:00',end:'21:00',avoided:2});
    assert.deepEqual(suggestedTime([],'2026-12-25'),{start:'09:00',end:'21:00',avoided:0});
    assert.equal(suggestedTime([event('2026-12-25','08:00','22:00')],'2026-12-25').start,'');
});
test('a trip key stays on the device until it is removed, and broken storage reads as empty',()=>{
    const saved=new Map(),storage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)};
    saveGroup({id:'a',key:'k',invite:'i'},storage);
    saveGroup({id:'a',key:'k',title:'看展'},storage);
    assert.deepEqual(myGroups(storage),[{id:'a',key:'k',invite:'i',title:'看展'}]);
    forgetGroup('a',storage);
    assert.deepEqual(myGroups(storage),[]);
    saved.set('node.groups.v1','{');
    assert.deepEqual(myGroups(storage),[]);
});
test('service refusals become plain messages',async()=>{
    await assert.rejects(groupRequest('/a',{fetcher:async()=>Response.json({error:'gone'},{status:404})}),error=>error.reason==='gone'&&/已失效/.test(error.message));
    await assert.rejects(groupRequest('/a',{fetcher:async()=>{throw new TypeError('x');}}),/連不上網路/);
});
