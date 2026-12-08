"""Private preview login. Account configuration and sessions remain server-side."""
from collections import deque
import hashlib
from hmac import compare_digest
from http.cookies import SimpleCookie, CookieError
import os
import secrets
from threading import Lock
from time import monotonic

COOKIE = '__Host-node_session'
LIFETIME = 8 * 3600


class Accounts:
    def __init__(self, name, password, clock=monotonic):
        self.name = name.strip()
        self.enabled = bool(0 < len(self.name) <= 80 and 16 <= len(password) <= 256)
        self.clock = clock
        self.salt = secrets.token_bytes(16)
        self.verifier = self.digest(password) if self.enabled else b''
        self.attempts = deque()
        self.sessions = {}
        self.lock = Lock()

    def digest(self, password):
        return hashlib.scrypt(password.encode(), salt=self.salt, n=16384, r=8, p=1)

    def session_key(self, header):
        try:
            value = SimpleCookie(header or '').get(COOKIE)
            return hashlib.sha256(value.value.encode()).digest() if value else None
        except CookieError:
            return None

    def user(self, header):
        with self.lock:
            key = self.session_key(header)
            return self.name if self.sessions.get(key, 0) > self.clock() else None

    def revoke(self, header):
        with self.lock:
            self.sessions.pop(self.session_key(header), None)

    def login(self, username, password):
        if not self.enabled:
            return 503, None
        if not isinstance(username, str) or len(username) > 80 or not isinstance(password, str) or len(password) > 256:
            return 400, None
        with self.lock:
            now = self.clock()
            while self.attempts and self.attempts[0] <= now - 60:
                self.attempts.popleft()
            if len(self.attempts) >= 10:
                return 429, None
            self.attempts.append(now)
            valid_password = compare_digest(self.digest(password), self.verifier)
            if not valid_password or not compare_digest(username.strip().encode(), self.name.encode()):
                return 401, None
            self.sessions = {key: expires for key, expires in self.sessions.items() if expires > now}
            if len(self.sessions) >= 32:
                self.sessions.pop(next(iter(self.sessions)))
            token = secrets.token_urlsafe(32)
            self.sessions[hashlib.sha256(token.encode()).digest()] = now + LIFETIME
            return 200, token


def session_cookie(token=''):
    return f'{COOKIE}={token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={LIFETIME if token else 0}'


ACCOUNT = Accounts(os.getenv('NODE_ACCOUNT_NAME', ''), os.getenv('NODE_ACCOUNT_PASSWORD', ''))
