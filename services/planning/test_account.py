import unittest
from account import Accounts, COOKIE, session_cookie


class AccountTests(unittest.TestCase):
    def test_session_revocation_expiry_and_cookie_flags(self):
        now = [1]
        accounts = Accounts('tester', 'a test-only password', lambda: now[0])
        self.assertEqual(accounts.login('tester', 'wrong'), (401, None))
        status, token = accounts.login('tester', 'a test-only password')
        self.assertEqual(status, 200)
        header = COOKIE+'='+token
        self.assertEqual(accounts.user(header), 'tester')
        self.assertNotIn(token, repr(accounts.sessions))
        self.assertIn('Secure; HttpOnly; SameSite=Strict', session_cookie(token))
        accounts.revoke(header)
        self.assertIsNone(accounts.user(header))
        _, token = accounts.login('tester', 'a test-only password')
        now[0] += 8*3600
        self.assertIsNone(accounts.user(COOKIE+'='+token))

    def test_disabled_and_rate_limit(self):
        self.assertEqual(Accounts('', '').login('x', 'y'), (503, None))
        now = [1]
        accounts = Accounts('tester', 'a test-only password', lambda: now[0])
        for _ in range(10):
            self.assertEqual(accounts.login('tester', 'wrong'), (401, None))
        self.assertEqual(accounts.login('tester', 'a test-only password'), (429, None))
        now[0] += 60
        self.assertEqual(accounts.login('tester', 'a test-only password')[0], 200)
