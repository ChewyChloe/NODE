import test from 'node:test';
import assert from 'node:assert/strict';
import {bookmarkKey,readBookmarks,writeBookmarks,validateCatalog,searchCatalog} from '../src/model.js';
import {loadCatalog} from '../src/repository.js';

test('fixture repository validates its snapshot and rejects impossible progress', async () => {
    const catalog = await loadCatalog();
    assert.equal(catalog.snapshot.source, 'fixture');
    assert.throws(() => validateCatalog({...catalog,snapshot:{...catalog.snapshot,progress:{current:12,total:10}}}));
});
test('search matches stations and activity categories without guessing', async () => {
    const catalog = await loadCatalog();
    assert.deepEqual(searchCatalog(catalog,' 山佳 ').map(x=>x.kind),['station']);
    assert.deepEqual(searchCatalog(catalog,'市集').map(x=>x.kind),['card']);
    assert.deepEqual(searchCatalog(catalog,'不存在'),[]);
});
test('bookmark storage filters invalid IDs and handles malformed or unavailable storage', () => {
    const memory = new Map();
    const storage = {getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
    memory.set(bookmarkKey,'[1,1,99,-1,"2"]');
    assert.deepEqual([...readBookmarks(storage,5)],[1]);
    assert.equal(writeBookmarks(storage,new Set([3])), true);
    assert.deepEqual([...readBookmarks(storage,5)],[3]);
    memory.set(bookmarkKey,'{');
    assert.equal(readBookmarks(storage,5).size,0);
    assert.equal(writeBookmarks(null,new Set()),false);
});
