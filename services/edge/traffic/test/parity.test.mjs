// Same synthetic TDX scenarios through the Python planning server and the Worker port.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {ProviderFailure} from '../tdx-client.mjs';
import {trafficResponse} from '../handler.mjs';

const here = fileURLToPath(new URL('../parity/', import.meta.url));
const python = (script, input) => execFileSync('python3', ['-I', here + script], {input, encoding: 'utf8', maxBuffer: 64 << 20});
const scenarios = JSON.parse(python('scenarios.py', ''));

async function runWorker(scenario) {
    const paths = [];
    const tdx = {
        async get(path) {
            paths.push(decodeURIComponent(path.replace(/\+/g, ' ')));
            for (const feed of scenario.tdx) {
                if (!path.includes(feed.match)) continue;
                if (feed.failure) throw new ProviderFailure(...feed.failure);
                return [structuredClone(feed.payload), feed.retrieved];
            }
            throw new ProviderFailure('endpoint', 404);
        },
        health: () => ({fake: true})
    };
    const walk = async (a, b) => {
        const seconds = 200 + 7 * a.id.length + 3 * b.id.length;
        return {status: 'ok', mode: 'walk', from: a.id, to: b.id, seconds, meters: seconds + 150,
            geometry: {type: 'LineString', coordinates: [[a.lon, a.lat], [b.lon, b.lat]]},
            source: 'FOSSGIS / OpenStreetMap', retrievedAt: scenario.now};
    };
    const weather = async () => ({...scenario.weather});
    const [status, body] = await trafficResponse(new URL('https://node.test' + scenario.path),
        {tdx, walk, weather, now: () => scenario.now});
    return [status, body, paths];
}

for (const scenario of scenarios) {
    test('parity: ' + scenario.name, async () => {
        const expected = JSON.parse(python('run_python.py', JSON.stringify(scenario)));
        const actual = JSON.parse(JSON.stringify(await runWorker(scenario)));
        assert.deepEqual(actual, expected);
    });
}
