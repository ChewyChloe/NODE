"""TDX client with a shared process budget. Only sanitized errors leave this module."""
from collections import deque
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import math
import os
from threading import Lock
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode

BASE='https://tdx.transportdata.tw'
TOKEN_PATH='/auth/realms/TDXConnect/protocol/openid-connect/token'


class ProviderFailure(Exception):
    def __init__(self, reason, http=None):
        super().__init__(reason)
        self.reason=reason
        self.http=http

    def status(self):
        return {'status':'unavailable','reason':self.reason,'http':self.http}


def retry_delay(header):
    try:
        numeric=float(header)
        return max(30,numeric) if math.isfinite(numeric) else 60
    except (TypeError,ValueError,OverflowError):
        try:
            return max(30,(parsedate_to_datetime(header)-datetime.now(timezone.utc)).total_seconds())
        except (TypeError,ValueError,OverflowError):
            return 60


class TDXClient:
    def __init__(self, transport, budget=24, per_minute=4, clock=time.monotonic, sleep=time.sleep, credentials=None):
        if not (1<=budget<=60 and 1<=per_minute<=6):
            raise ValueError('invalid local TDX budget')
        self.transport=transport
        self.budget=budget
        self.per_minute=per_minute
        self.clock=clock
        self.sleep=sleep
        self.credentials=credentials or (lambda:(os.getenv('TDX_CLIENT_ID'),os.getenv('TDX_CLIENT_SECRET')))
        self.lock=Lock()
        self.calls=deque()
        self.token=None
        self.expires=0
        self.cooldown=0
        self.cache={}
        self.attempts=0
        self.failures=0
        self.consecutive=0
        self.cooldown_http=None

    def _request(self,path,headers=None,data=None):
        now=self.clock()
        while self.calls and now-self.calls[0]>=3600:
            self.calls.popleft()
        if now<self.cooldown:
            raise ProviderFailure('cooldown',self.cooldown_http)
        if len(self.calls)>=self.budget or sum(now-stamp<60 for stamp in self.calls)>=self.per_minute:
            raise ProviderFailure('local-budget')
        self.calls.append(now)
        self.attempts+=1
        try:
            response=self.transport(BASE+path,headers,data)
            self.consecutive=0
            return response
        except HTTPError as error:
            self.failures+=1
            status=error.code
            if status==429:
                self.cooldown=now+retry_delay(error.headers.get('Retry-After') if error.headers else None)
                self.cooldown_http=429
            elif status>=500:self._provider_failure(now)
            reason={400:'invalid-request',401:'authentication',403:'permission',404:'endpoint',429:'rate-limit'}.get(status,'provider')
            raise ProviderFailure(reason,status) from None
        except (URLError,TimeoutError,OSError):
            self.failures+=1
            self._provider_failure(now)
            raise ProviderFailure('network') from None
        except (ValueError,TypeError):
            self.failures+=1
            raise ProviderFailure('schema') from None

    def _provider_failure(self,now):
        self.consecutive+=1
        if self.consecutive>=3:
            self.cooldown=now+30
            self.cooldown_http=None

    def _token(self):
        if self.token and self.clock()<self.expires:
            return self.token
        # TDX_PROXY_AUTH=1: an egress proxy adds HTTP Basic client credentials to the
        # token request, so this process never holds the secret.
        if os.getenv('TDX_PROXY_AUTH')=='1':
            form={'grant_type':'client_credentials'}
        else:
            client,secret=self.credentials()
            if not client or not secret:
                raise ProviderFailure('needs-credentials')
            form={'grant_type':'client_credentials','client_id':client,'client_secret':secret}
        body=urlencode(form).encode()
        issued=self.clock()
        try:
            payload=self._request(TOKEN_PATH,{'Content-Type':'application/x-www-form-urlencoded'},body)
        except ProviderFailure as error:
            if error.http in (400,401):
                raise ProviderFailure('invalid-credentials',error.http) from None
            raise
        token=payload.get('access_token') if isinstance(payload,dict) else None
        ttl=payload.get('expires_in') if isinstance(payload,dict) else None
        if not isinstance(token,str) or not token or type(ttl) is not int or not 1<=ttl<=86400:
            raise ProviderFailure('token-schema')
        self.token=token
        self.expires=issued+ttl-min(30,ttl/4)
        return token

    def get(self,path,ttl):
        if not path.startswith('/api/basic/') or any(ord(c)<33 or ord(c)>126 for c in path):
            raise ProviderFailure('invalid-request')
        with self.lock:
            existing=self.cache.get(path)
            if existing and existing[0]>self.clock():
                return existing[1],existing[2]
            for attempt in range(2):
                try:
                    payload=self._request(path,{'Authorization':'Bearer '+self._token()})
                    break
                except ProviderFailure as error:
                    if attempt or error.reason not in ('authentication','provider','network'):
                        raise
                    if error.reason=='authentication':
                        self.token=None
                    elif error.reason=='provider' and (error.http or 0)<500:
                        raise
                    else:
                        # One bounded backoff rather than retrying permission or quota errors.
                        self.sleep(0.5*2**attempt)
            stamp=int(time.time()*1000)
            if len(self.cache)>=64:
                self.cache.pop(next(iter(self.cache)))
            self.cache[path]=(self.clock()+ttl,payload,stamp)
            return payload,stamp

    def health(self):
        with self.lock:
            return {'attempts':self.attempts,'failures':self.failures,
                    'tokenCached':bool(self.token and self.expires>self.clock()),
                    'tokenRefreshInSeconds':max(0,int(self.expires-self.clock())),
                    'localHourlyBudget':self.budget,'localMinuteBudget':self.per_minute,
                    'providerQuota':'unknown','cooldownSeconds':max(0,int(self.cooldown-self.clock()))}
