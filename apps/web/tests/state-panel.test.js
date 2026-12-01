import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveStateArtwork,withStateTimeout,businessStates} from '../src/core/state-panel.js';

const manifest=JSON.parse(readFileSync(new URL('../../../design/state-illustration-library/manifest.json',import.meta.url)));

test('status imagery stays behind visual and semantic gates',()=>{
    assert.equal(manifest.assets.length,24);
    assert.equal(resolveStateArtwork(manifest,'loading','v1'),null);
    assert.equal(resolveStateArtwork(manifest,'loading','v1',{preview:true}).id,'loading_v1');
    const approved={...manifest,assets:manifest.assets.map(asset=>({...asset,visualReview:'APPROVED'}))};
    assert.equal(resolveStateArtwork(approved,'notification_disabled','v2'),null);
    assert.equal(resolveStateArtwork(approved,'notification_disabled','v1').id,'notification_disabled_v1');
    assert.equal(resolveStateArtwork(approved,'notification_disabled').id,'notification_disabled_v1');
    assert.equal(resolveStateArtwork(approved,'transit_alert').id,'transit_alert_v1');
    assert.equal(resolveStateArtwork(manifest,'notification_disabled','v2',{preview:true}).id,'notification_disabled_v2');
    assert.equal(businessStates.camera_denied.art,'MISSING_ASSET');
});

test('async state follows actual success, failure and timeout',async()=>{
    assert.equal(await withStateTimeout(()=>5),5);
    await assert.rejects(withStateTimeout(()=>Promise.reject(new Error('Network unavailable'))),/Network/);
    let signal;
    await assert.rejects(withStateTimeout(value=>{signal=value;return new Promise(()=>{});},{timeout:5}),/逾時/);
    assert.equal(signal.aborted,true);
});
