import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLocationAssetRegistry} from '../src/core/location-assets.js';

const manifest=JSON.parse(readFileSync(new URL('../../../design/location-library/manifest.json',import.meta.url)));
const station={stationId:'yingge',placeType:'station',context:'map'};

test('location registry gates unreviewed crops and prioritizes exact matches',()=>{
    assert.equal(manifest.assets.length,12);
    const draft={assets:manifest.assets.map(asset=>({...asset,processing:'EXTRACTED'}))};
    assert.equal(createLocationAssetRegistry(draft).resolve(station),null);
    const preview=createLocationAssetRegistry(draft,{preview:true});
    assert.equal(preview.resolve(station).id,'yingge_station');
    assert.equal(preview.resolve({...station,stationId:'zhongli'}).id,'railway_station');
    assert.equal(preview.resolve({placeType:'museum',context:'explore'}),null);
    assert.equal(preview.resolve({placeId:'ceramics',context:'explore'}).id,'ceramics_museum');
    const generic=draft.assets.find(asset=>asset.id==='railway_station');
    generic.visualReview='APPROVED';
    assert.equal(createLocationAssetRegistry(draft).resolve(station).id,'railway_station');
});
