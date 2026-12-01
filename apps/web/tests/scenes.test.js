import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveScene} from '../src/core/scenes.js';

const manifest=JSON.parse(readFileSync(new URL('../../../design/scene-library/manifest.json',import.meta.url)));
const preview={preview:true};
test('scene resolver honors visual approval, manual choice, and evidence',()=>{
    assert.equal(manifest.assets.length,24);
    const unapproved={...manifest,assets:manifest.assets.map(asset=>({...asset,visualReview:'NOT_REVIEWED'}))};
    assert.equal(resolveScene(unapproved,{transport:'rail'}),null);
    assert.equal(resolveScene(manifest,{transport:'rail'}).id,'train_window_v1');
    assert.equal(resolveScene(manifest,{transport:'rail'},preview).id,'train_window_v1');
    assert.equal(resolveScene(manifest,{manualId:'night_railway_v2'},preview).id,'night_railway_v2');
    assert.equal(resolveScene(manifest,{time:'night',transport:'rail'},preview).sceneType,'night_railway');
    assert.equal(resolveScene(manifest,{weather:'rain',transport:'bus'},preview).id,'rainy_bus_stop_v2');
    assert.equal(resolveScene(manifest,{explore:'ceramics'},preview).sceneType,'pottery_workshop');
    assert.equal(resolveScene(manifest,{manualId:'absent'},preview),null);
});
