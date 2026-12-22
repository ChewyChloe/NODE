import test from 'node:test';
import assert from 'node:assert/strict';
import {slideProgress,SLIDE_DONE} from '../src/core/slide-button.js';
test('the knob stays on its track, and a short slide does not count',()=>{
    assert.equal(slideProgress(-40,200),0);
    assert.equal(slideProgress(400,200),1);
    assert.equal(slideProgress(50,0),0);
    assert.ok(slideProgress(120,200)<SLIDE_DONE);
    assert.ok(slideProgress(180,200)>=SLIDE_DONE);
});
