"""Serve only the NODE traffic endpoints behind an authenticated HTTPS edge."""
import argparse
from hmac import compare_digest
from http.server import ThreadingHTTPServer
import os
from urllib.parse import urlsplit

from server import Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=3312)
    args = parser.parse_args()
    key = os.environ.get('NODE_TRAFFIC_KEY', '').encode()
    if len(key) < 32:
        parser.error('NODE_TRAFFIC_KEY must contain at least 32 bytes')

    class TrafficOrigin(Handler):
        def do_GET(self):
            if urlsplit(self.path).path not in {
                '/api/corridors', '/api/corridor-evidence', '/api/boarding-arrivals'
            }:
                return self.send_json({'error': 'not found'}, 404)
            supplied = self.headers.get('X-Node-Traffic-Key', '').encode()
            if not compare_digest(supplied, key):
                return self.send_json({'error': 'unauthorized'}, 401)
            return super().do_GET()

        def do_HEAD(self):
            self.send_response(405)
            self.end_headers()

        def do_POST(self):
            self.send_json({'error': 'method not allowed'}, 405)

    with ThreadingHTTPServer((args.host, args.port), TrafficOrigin) as server:
        server.serve_forever()


if __name__ == '__main__':
    main()
