import test from 'node:test';
import assert from 'node:assert/strict';
import {newlyEarned,freshOf} from '../src/core/badge-seen.js';

const memory=()=>{const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};};
const row=(id,complete,...steps)=>({id,complete,steps:steps.map(done=>({done}))});
let clock=1e6;
const look=(rows,storage)=>newlyEarned(rows,storage,clock+=10000);

test('a badge and its steps are new once, then never again',()=>{
    const storage=memory();
    assert.deepEqual([...look([row('a',false,false,false)],storage).badges],[]);
    const first=look([row('a',false,true,false)],storage);
    assert.deepEqual([[...first.badges],[...first.steps]],[[],['a:0']]);
    const second=look([row('a',true,true,true),row('b',false,false)],storage);
    assert.deepEqual([[...second.badges],[...second.steps]],[['a'],['a:1']]);
    const again=look([row('a',true,true,true),row('b',false,false)],storage);
    assert.equal(again.badges.size+again.steps.size,0);
});
test('a badge that is lost and earned again plays again; broken or missing storage never replays',()=>{
    const storage=memory();
    look([row('a',true,true)],storage);
    look([row('a',false,false)],storage);
    assert.deepEqual([...look([row('a',true,true)],storage).badges],['a']);
    storage.setItem('node.badges.seen.v1','{');
    assert.deepEqual([...look([row('a',true,true)],storage).badges],['a']);
    assert.equal(look([row('a',true,true)],null).badges.size,0);
});
test('a second draw within a few seconds still counts the badge as new, a later one does not',()=>{
    const storage=memory(),rows=[row('z',true,true)];
    assert.deepEqual([...newlyEarned(rows,storage,5e6).badges],['z']);
    assert.deepEqual([...newlyEarned(rows,storage,5e6+800).badges],['z']);
    assert.equal(newlyEarned(rows,storage,5e6+9000).badges.size,0);
});
test('station stamps and passport badges are tracked apart from mission badges',()=>{
    const storage=memory();
    assert.deepEqual([...freshOf('stamps',['taoyuan'],storage,9e6)],['taoyuan']);
    assert.deepEqual([...freshOf('medals',['0'],storage,9e6+20000)],['0']);
    assert.equal(freshOf('stamps',['taoyuan'],storage,9e6+40000).size,0);
    assert.deepEqual([...freshOf('stamps',['taoyuan','neili'],storage,9e6+60000)],['neili']);
    assert.equal(newlyEarned([],storage,9e6+80000).badges.size,0);
    assert.equal(freshOf('stamps',['taoyuan','neili'],storage,9e6+100000).size,0);
});
test('place stamps and memorial marks each have their own list',()=>{
    const storage=memory();
    assert.deepEqual([...freshOf('places',['story:rail-vision'],storage,2e7)],['story:rail-vision']);
    assert.deepEqual([...freshOf('memorials',['corridor'],storage,2e7+20000)],['corridor']);
    assert.equal(freshOf('places',['story:rail-vision'],storage,2e7+40000).size,0);
    assert.equal(freshOf('memorials',['corridor'],storage,2e7+60000).size,0);
});
test('a monthly task badge earned again is new again, because its id carries the count',()=>{
    const storage=memory();
    assert.deepEqual([...freshOf('tasks',['district:1'],storage,3e7)],['district:1']);
    assert.equal(freshOf('tasks',['district:1'],storage,3e7+20000).size,0);
    assert.deepEqual([...freshOf('tasks',['district:2'],storage,3e7+40000)],['district:2']);
});
