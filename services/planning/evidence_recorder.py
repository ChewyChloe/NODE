"""Write scoped, normalized evidence. Caller must verify retention terms before saving."""
import hashlib
import re
import secrets

from guardian_evidence import source_epoch
from traffic import boarding_status

ROUTE=re.compile(r'^[A-Z0-9]{1,30}$')


def bus_receipt(rows, keys, retrieved):
    salt=secrets.token_bytes(32)
    samples=[]
    for row in rows:
        try:
            route,sub,direction,stop=(row[key] for key in ('RouteUID','SubRouteUID','Direction','StopUID'))
            sequence=row['StopSequence']
            if ((route,sub,direction) not in keys or not ROUTE.fullmatch(stop) or
                type(sequence) is not int or sequence<=0):
                continue
            source=source_epoch(row['SrcUpdateTime'])
            status=boarding_status(row,retrieved)
            plate=row.get('PlateNumb')
            vehicle=hashlib.sha256(salt+plate.encode()).hexdigest()[:16] if isinstance(plate,str) and plate.strip() not in ('','-','-1','0') else None
            samples.append({'routeId':route,'subRouteId':sub,'direction':direction,'stopId':stop,'stopSequence':sequence,
                            'vehicleRef':vehicle,'sourceUpdated':source,'stopStatus':row.get('StopStatus'),
                            'eta':status.get('estimatedAt'),'nextScheduledAt':status.get('nextScheduledAt'),
                            'validUntil':status.get('validUntil'),'reason':status['reason']})
        except (ValueError,KeyError,TypeError,AttributeError):
            continue
    return {'version':1,'kind':'ARCHIVE','service':'TDX Bus N1','retrievedAt':retrieved,'samples':samples}
