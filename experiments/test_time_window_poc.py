"""Synthetic counterexamples for Phase 0, not production acceptance tests."""
import unittest
from datetime import datetime
from time_window_poc import ReturnEvent, choose_window

def t(value):
    return datetime.fromisoformat('2026-12-01T' + value + ':00+08:00')

class EventWindowExperiment(unittest.TestCase):
    def evaluate(self, events, **overrides):
        args = dict(now=t('09:00'), evidence_expires=t('09:10'),
                    arrive_place=t('09:30'), arrive_by=t('13:00'),
                    buffer_seconds=1200, minimum_visit_seconds=900,
                    protected_seconds=0, events=tuple(events), events_complete=True)
        args.update(overrides)
        return choose_window(**args)

    def test_exact_deadline_after_buffer_is_feasible(self):
        d=self.evaluate([ReturnEvent(t('11:30'),t('12:40'))])
        self.assertEqual((d.status,d.latest_departure,d.usable_seconds),('feasible',t('11:30'),7200))

    def test_one_minute_late_after_buffer_is_rejected(self):
        self.assertEqual(self.evaluate([ReturnEvent(t('11:30'),t('12:41'))]).status,'infeasible')

    def test_later_express_can_beat_an_earlier_slow_service(self):
        # A binary search assuming early feasibility would miss this later express.
        d=self.evaluate([ReturnEvent(t('10:00'),t('13:10')),
                         ReturnEvent(t('10:30'),t('12:30')),
                         ReturnEvent(t('11:00'),t('13:30'))])
        self.assertEqual(d.latest_departure,t('10:30'))

    def test_cancelled_latest_return_does_not_extend_stay(self):
        d=self.evaluate([ReturnEvent(t('10:00'),t('12:00')),
                         ReturnEvent(t('11:00'),t('12:30'),True)])
        self.assertEqual(d.latest_departure,t('10:00'))

    def test_stale_and_incomplete_snapshots_are_unknown(self):
        events=[ReturnEvent(t('10:00'),t('12:00'))]
        self.assertEqual(self.evaluate(events,evidence_expires=t('09:00')).status,'unknown')
        self.assertEqual(self.evaluate(events,events_complete=False).status,'unknown')

    def test_protected_queue_and_rest_cannot_be_squeezed(self):
        events=[ReturnEvent(t('10:00'),t('12:00'))]
        self.assertEqual(self.evaluate(events,protected_seconds=1200).status,'infeasible')
        self.assertEqual(self.evaluate(events,protected_seconds=900).usable_seconds,900)

    def test_cross_midnight_preserves_service_day(self):
        d=self.evaluate([ReturnEvent(datetime.fromisoformat('2026-12-02T00:30:00+08:00'),
                                    datetime.fromisoformat('2026-12-02T01:00:00+08:00'))],
                        now=t('23:00'),evidence_expires=t('23:30'),arrive_place=t('23:50'),
                        arrive_by=datetime.fromisoformat('2026-12-02T01:20:00+08:00'))
        self.assertEqual(d.usable_seconds,2400)

    def test_naive_time_is_rejected(self):
        with self.assertRaisesRegex(ValueError,'Timezone-aware'):
            self.evaluate([],now=datetime(2026,12,1,9))

if __name__ == '__main__':
    unittest.main()
