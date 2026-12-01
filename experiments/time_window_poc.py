"""Phase 0 synthetic event-enumeration experiment, NOT a production router.

Input events are assumed to have already verified full return itineraries.
No real provider data, geospatial routing, AI, notifications or UI dependency.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

@dataclass(frozen=True)
class ReturnEvent:
    leave_place: datetime
    arrive_destination: datetime
    cancelled: bool = False

@dataclass(frozen=True)
class Decision:
    status: Literal['feasible', 'infeasible', 'unknown']
    latest_departure: datetime | None
    usable_seconds: int | None


def choose_window(*, now: datetime, evidence_expires: datetime,
                  arrive_place: datetime, arrive_by: datetime,
                  buffer_seconds: int, minimum_visit_seconds: int,
                  protected_seconds: int, events: tuple[ReturnEvent, ...],
                  events_complete: bool) -> Decision:
    """Only prove bounded event selection under explicit fixture assumptions."""
    times = [now, evidence_expires, arrive_place, arrive_by]
    times += [t for event in events for t in (event.leave_place, event.arrive_destination)]
    if any(t.tzinfo is None or t.utcoffset() is None for t in times):
        raise ValueError('Timezone-aware timestamps required')
    if min(buffer_seconds, minimum_visit_seconds, protected_seconds) < 0:
        raise ValueError('Nonnegative durations required')
    if evidence_expires <= now or not events_complete:
        return Decision('unknown', None, None)
    feasible = []
    for event in events:
        if event.arrive_destination < event.leave_place:
            raise ValueError('Invalid return event ordering')
        usable = int((event.leave_place - max(now, arrive_place)).total_seconds()) - protected_seconds
        if (not event.cancelled and usable >= minimum_visit_seconds
                and event.arrive_destination + timedelta(seconds=buffer_seconds) <= arrive_by):
            feasible.append((event.leave_place, usable))
    if not feasible:
        return Decision('infeasible', None, None)
    leave, usable = max(feasible)
    return Decision('feasible', leave, usable)
