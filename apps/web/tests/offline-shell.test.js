import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {dirname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const read=path=>readFileSync(join(root,path),'utf8');
const shell=new Set([...read('sw.js').matchAll(/"([^"\n]+)"/g)].map(match=>match[1]));

test('the offline shell holds every module and style sheet the app loads', ()=>{
    const html=read('index.html');
    const queue=[...html.matchAll(/(?:src|href)="\.?\/?([^":#?]+\.(?:js|css|mjs))[^"]*"/g)].map(match=>match[1]);
    assert.ok(queue.length,'index.html entry points');
    const seen=new Set();
    while(queue.length){
        const path=queue.pop();
        if(seen.has(path))continue;
        seen.add(path);
        const text=read(path);
        const found=path.endsWith('.css')?text.matchAll(/@import\s+(?:url\()?["']([^"')]+)["']/g)
            :text.matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g);
        for(const match of found)queue.push(normalize(join(dirname(path),match[1].split('?')[0])));
    }
    assert.ok(seen.size>40,'walked '+seen.size);
    assert.deepEqual([...seen].filter(path=>!shell.has(path)),[]);
});
test('every file in the offline shell exists, or the whole install would fail', ()=>{
    const missing=[...shell].filter(path=>/\.[a-z0-9]+$/i.test(path)&&!existsSync(join(root,path)));
    assert.deepEqual(missing,[]);
});
test('data files named in the source are available offline', ()=>{
    const used=new Set();
    for(const path of [...shell].filter(name=>name.endsWith('.js')))
        for(const match of read(path).matchAll(/["'`]\.?\/?(assets\/data\/[\w-]+\.json)/g))used.add(match[1]);
    assert.deepEqual([...used].filter(path=>!shell.has(path)),[]);
});
