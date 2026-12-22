import copy
import datetime as dt
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'tools'))
from check_timetables import TAIPEI, problems  # noqa: E402

PUBLISHED = json.loads((ROOT / 'data' / 'timetables.json').read_text())
NOW = dt.datetime.fromtimestamp(PUBLISHED['fetchedAt'] / 1000, TAIPEI) + dt.timedelta(minutes=20)


class CheckTimetables(unittest.TestCase):
    def check(self, change, now=NOW):
        new = copy.deepcopy(PUBLISHED)
        change(new)
        return ' | '.join(problems(new, PUBLISHED, now))

    def test_published_file_passes_when_fresh(self):
        self.assertEqual(self.check(lambda new: None), '')

    def test_old_file_is_refused(self):
        self.assertIn('fetchedAt', self.check(lambda new: None, NOW + dt.timedelta(days=3)))

    def test_missing_day_is_refused(self):
        self.assertIn('days in a row', self.check(lambda new: new['tra']['days'].pop(sorted(new['tra']['days'])[5])))

    def test_short_range_is_refused(self):
        def cut(new):
            for day in sorted(new['thsr']['days'])[10:]:
                del new['thsr']['days'][day]
        self.assertIn('days in a row', self.check(cut))

    def test_day_with_few_trains_is_refused(self):
        def thin(new):
            day = sorted(new['tra']['days'])[2]
            new['tra']['days'][day] = new['tra']['days'][day][:50]
        self.assertIn('only 50 trains', self.check(thin))

    def test_unlisted_train_is_refused(self):
        self.assertIn('not listed', self.check(lambda new: new['thsr']['trains'].pop()))

    def test_lost_route_walks_and_fares_are_refused(self):
        def lose(new):
            gone = new['bus']['schedule'][0]['RouteUID']
            new['bus']['schedule'] = [row for row in new['bus']['schedule'] if row['RouteUID'] != gone]
            new['walks'] = []
            new['fares']['thsr'] = dict.fromkeys(new['fares']['thsr'], [])
        found = self.check(lose)
        for text in ('missing routes', 'walks: 0', 'THSR fares: no answer'):
            self.assertIn(text, found)


if __name__ == '__main__':
    unittest.main()
