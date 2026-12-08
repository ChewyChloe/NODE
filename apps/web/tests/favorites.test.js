import test from 'node:test';
import assert from 'node:assert/strict';
import {favoriteRows,statusCounts,visibleRows,setStatus,unsave,deleteList,listName,toggleListItem,listCover,typesOf} from '../src/local/favorites-data.js';

const catalog=[{id:'ceramics',name:'鶯歌陶瓷博物館',type:'展覽',station:'yingge'},{id:'walk',name:'鶯歌站至陶博館',type:'散步',station:'yingge'},
    {id:'cafe',name:'丹馬克咖啡館',type:'咖啡廳',station:'zhongli'}];
const saved=[{id:'ceramics',place:'ceramics',status:'visited'},{id:'walk',place:'walk',status:'wish'},{id:'cafe',place:'cafe',status:'wish'}];

test('counts come from the stored favorites', () => {
    const rows=favoriteRows(saved,catalog);
    assert.deepEqual(statusCounts(rows),{all:3,wish:2,visited:1});
    assert.deepEqual(statusCounts(favoriteRows([],catalog)),{all:0,wish:0,visited:0});
    assert.equal(favoriteRows([{id:'x',place:'gone',status:'wish'}],catalog)[0].name,'gone');
});

test('status tab, type filter and sort orders', () => {
    const rows=favoriteRows(saved,catalog);
    assert.deepEqual(visibleRows(rows,{status:'wish'}).map(r=>r.id),['cafe','walk'],'recent first');
    assert.deepEqual(visibleRows(rows,{type:'展覽'}).map(r=>r.id),['ceramics']);
    assert.deepEqual(visibleRows(rows,{sort:'station'},['yingge','zhongli']).map(r=>r.station),['yingge','yingge','zhongli']);
    assert.equal(visibleRows(rows,{sort:'name'}).length,3);
    assert.deepEqual(rows.map(r=>r.id),['ceramics','walk','cafe'],'input order untouched');
    assert.deepEqual(typesOf(rows),[...new Set(typesOf(rows))]);
});

test('status change keeps the saved order; unknown status is refused', () => {
    const next=setStatus(saved,'walk','visited');
    assert.deepEqual(next.map(r=>r.place),['ceramics','walk','cafe']);
    assert.equal(next[1].status,'visited');
    assert.equal(setStatus([],'cafe','wish')[0].status,'wish');
    assert.throws(()=>setStatus(saved,'walk','checked-in'));
});

test('unsave leaves lists in place; deleting a list leaves favorites in place', () => {
    const data={favorites:structuredClone(saved),lists:[{id:'l',name:'週末散步',items:['walk','cafe']}]};
    unsave(data,'walk');
    assert.deepEqual(data.lists[0].items,['cafe']);
    assert.equal(data.favorites.length,2);
    deleteList(data,'l');
    assert.equal(data.lists.length,0);
    assert.equal(data.favorites.length,2);
});

test('list names are trimmed, unique and bounded; items toggle', () => {
    const lists=[{id:'a',name:'下次想去',items:[]}];
    assert.equal(listName('  通勤途中 ',lists),'通勤途中');
    assert.throws(()=>listName('下次想去',lists),/同名/);
    assert.equal(listName('下次想去',lists,'a'),'下次想去','renaming to its own name is fine');
    assert.throws(()=>listName('   ',lists));
    assert.throws(()=>listName('字'.repeat(61),lists));
    assert.deepEqual(toggleListItem({items:['a']},'b'),['a','b']);
    assert.deepEqual(toggleListItem({items:['a','b']},'a'),['b']);
});

test('list cover uses the first still-saved place with artwork', () => {
    const art=id=>id==='cafe'?{src:'cafe.png'}:id==='walk'?{src:'walk.png'}:null;
    assert.deepEqual(listCover({items:['gone','walk','cafe']},new Set(['walk','cafe']),art),{src:'walk.png'});
    assert.equal(listCover({items:['gone']},new Set(),art),null);
});
