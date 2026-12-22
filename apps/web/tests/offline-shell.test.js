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

test('the stored page is never a redirected response, because browsers refuse those offline',async()=>{
    const {runInNewContext}=await import('node:vm');
    const handlers={},saved=new Map(),waits=[];
    const key=target=>String(target.url??target);
    const redirected=()=>Object.defineProperty(new Response('page',{headers:{'Content-Type':'text/html'}}),'redirected',{value:true});
    const cache={addAll:async list=>{for(const item of list)saved.set(key(item),redirected());},match:async target=>saved.get(key(target)),put:async(target,value)=>saved.set(key(target),value)};
    runInNewContext(read('sw.js'),{URL,Request,Response,caches:{open:async()=>cache},
        self:{registration:{scope:'https://node.test/'},addEventListener:(name,run)=>{handlers[name]=run;}}});
    handlers.install({waitUntil:work=>waits.push(work)});
    await Promise.all(waits);
    const page=saved.get('https://node.test/index.html');
    assert.equal(page.redirected,false);
    assert.equal(await page.text(),'page');
    assert.equal(page.headers.get('Content-Type'),'text/html');
});

test('no page changes the size of the shared top bar or bottom navigation',()=>{
    for(const file of ['companion.css','core.css','planning.css','local.css','styles.css']){
        const css=read(file).replace(/\/\*[\s\S]*?\*\//g,'');
        for(const [,selector,body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
            if(!/data-page/.test(selector)||!/(?<![-\w.])(?:nav|header)(?![-\w])/.test(selector.replace(/\[[^\]]*\]/g,'')))continue;
            assert.doesNotMatch(body,/(?:^|[;\s])(?:min-height|height|padding|font-size)\s*:/,file+' '+selector.trim());
        }
    }
});

test('the brand bar never carries its own back button; 返回 has one form, in the page top',async()=>{
    const {header}=await import('../src/components.js');
    for(const page of ['home','map','explore','passport','user','core-companion','local-tasks'])assert.doesNotMatch(header(page),/page-back|undefined/);
});
