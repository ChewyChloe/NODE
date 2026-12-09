import unittest
from datetime import datetime, timezone

from google_maps import MapsFacts

PLACE = {'id': 'ceramics', 'name': '新北市立鶯歌陶瓷博物館', 'district': '鶯歌區', 'lat': 24.94925, 'lon': 121.35203}
STATION = {'id': 'yingge', 'lat': 24.95455, 'lon': 121.35516}
FOUND = {'places': [{'id': 'ChIJtest', 'location': {'latitude': 24.949251, 'longitude': 121.352032},
                     'googleMapsLinks': {'placeUrl': 'https://maps.google.com/maps?cid=1'},
                     'attribution': {'title': '陶瓷博物館 - Google Maps', 'url': 'https://maps.google.com/maps?cid=1'}}],
         'summary': 'Mon-Fri: 9:30AM-5PM'}
ROUTE = {'routes': [{'distanceMeters': 795, 'duration': '632s'}]}


def fake(replies, sent):
    def transport(payload):
        sent.append(payload['params'])
        return {'jsonrpc': '2.0', 'id': payload['id'], 'result': {'structuredContent': replies[payload['params']['name']]}}
    return transport


class GoogleMapsTests(unittest.TestCase):
    def make(self, replies, sent, clock=None):
        return MapsFacts(fake(replies, sent), clock=clock or (lambda: 0),
                         now=lambda: datetime(2026, 12, 9, 1, 0, tzinfo=timezone.utc), enabled=lambda: True)

    def test_walk_link_and_attribution_without_hours(self):
        sent = []
        result = self.make({'search_places': FOUND, 'compute_routes': ROUTE}, sent).lookup(PLACE, STATION)
        self.assertEqual(result['walk'], {'meters': 795, 'seconds': 632, 'from': 'yingge'})
        self.assertEqual(result['placeUrl'], 'https://maps.google.com/maps?cid=1')
        self.assertEqual(result['retrievedAt'], '2026-12-09T01:00:00+00:00')
        self.assertNotIn('hours', result)
        self.assertNotIn('summary', str(result))
        self.assertFalse(sent[0].get('arguments', {}).get('includeExtendedDetails'))
        self.assertEqual(sent[1]['arguments']['destination'], {'placeId': 'ChIJtest'})

    def test_far_match_is_not_used(self):
        far = {'places': [{**FOUND['places'][0], 'location': {'latitude': 25.05, 'longitude': 121.5}}]}
        sent = []
        self.assertEqual(self.make({'search_places': far, 'compute_routes': ROUTE}, sent).lookup(PLACE, STATION),
                         {'status': 'unmatched'})
        self.assertEqual(len(sent), 1)

    def test_bad_route_gives_no_walk(self):
        result = self.make({'search_places': FOUND, 'compute_routes': {'routes': [{'duration': 'soon'}]}}, []).lookup(PLACE, STATION)
        self.assertIsNone(result['walk'])

    def test_cache_and_failure(self):
        clock = [0]
        sent = []
        maps = self.make({'search_places': FOUND, 'compute_routes': ROUTE}, sent, clock=lambda: clock[0])
        maps.lookup(PLACE, STATION)
        maps.lookup(PLACE, STATION)
        self.assertEqual(len(sent), 2)

        def broken(payload):
            return {'result': {'isError': True, 'content': []}}
        failing = MapsFacts(broken, clock=lambda: 0, enabled=lambda: True)
        self.assertEqual(failing.lookup(PLACE, STATION), {'status': 'unavailable'})

    def test_unconfigured(self):
        self.assertEqual(MapsFacts(enabled=lambda: False).lookup(PLACE, STATION), {'status': 'unconfigured'})


if __name__ == '__main__':
    unittest.main()
