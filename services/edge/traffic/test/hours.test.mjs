import assert from 'node:assert/strict';
import test from 'node:test';
import {DATA, HOURS_MAX_AGE_DAYS, scheduledVisits} from '../handler.mjs';

const corridor = DATA.corridors['taipei-ncu'];
const nodes = Object.fromEntries(corridor.nodes.map(node => [node.id, node]));
const walks = corridor.venues.flatMap(({id, station}) => [[station, id], [id, station]])
    .map(([from, to]) => ({status: 'ok', from, to, mode: 'walk', seconds: 300, meters: 300}));
const open = day => {
    const evidence = {places: [], edges: []};
    const venues = corridor.venues.map(venue => ({...venue, planningHours: {...venue.planningHours, checked: day}}));
    scheduledVisits(evidence, day, venues, nodes, walks);
    return evidence.places.map(place => place.title);
};

test('each venue closes on its own published days', () => {
    // 2027-01-04 is the first Monday, 2027-01-11 the second.
    assert.deepEqual(open('2027-01-04'), []);
    assert.deepEqual(open('2027-01-11'), ['鶯歌陶瓷博物館']);
    assert.equal(open('2027-01-12').length, 3);
});

test('hours that have not been re-read within the limit are not used', () => {
    const evidence = {places: [], edges: []};
    const stale = new Date(Date.parse(corridor.venues[0].planningHours.checked) + (HOURS_MAX_AGE_DAYS + 1) * 86400000);
    while (stale.getUTCDay() === 1) stale.setUTCDate(stale.getUTCDate() + 1);
    scheduledVisits(evidence, stale.toISOString().slice(0, 10), corridor.venues, nodes, walks);
    assert.deepEqual(evidence.places, []);
});
