import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import worker from '../../traffic-worker.mjs';

test('pages carry the security headers, matching the static _headers file', async () => {
    const env = {ASSETS: {fetch: async () => new Response('<body></body>', {headers: {'Content-Type': 'text/html'}})}};
    const response = await worker.fetch(new Request('https://node.test/'), env);
    assert.equal(await response.text(), '<body></body>');
    const listed = [...readFileSync(new URL('../../../../apps/web/_headers', import.meta.url), 'utf8').matchAll(/^ {2}([\w-]+): (.+)$/gm)];
    assert.equal(listed.length, 5);
    for (const [, name, value] of listed) assert.equal(response.headers.get(name), value, name);
    const api = await worker.fetch(new Request('https://node.test/api/none'), env);
    assert.equal(api.headers.get('x-content-type-options'), 'nosniff');
});
