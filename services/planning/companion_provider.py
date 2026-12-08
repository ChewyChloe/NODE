"""Optional server-side intent classification. Tool execution stays on-device."""
import json
import os
from threading import Lock
from time import monotonic
from urllib.request import Request, urlopen

KINDS = ('explore', 'journal', 'replan', 'direct', 'safety', 'events', 'place-status',
         'bookstore', 'meeting', 'community', 'heritage', 'history-book')
SCHEMA = {
    'kind': {'enum': [*KINDS, None]},
    'minutes': {'type': ['integer', 'null'], 'minimum': 0, 'maximum': 999},
    'maxWalkMeters': {'type': ['integer', 'null'], 'minimum': 0, 'maximum': 100000},
    'maxFare': {'enum': [0, None]},
    'indoor': {'type': 'boolean'}, 'novel': {'type': 'boolean'},
    'free': {'type': 'boolean'}, 'running': {'type': 'boolean'},
    'explicitDeadline': {'type': 'boolean'},
    'query': {'enum': ['活動', '市集', '展覽', None]},
    'interests': {'type': 'array', 'items': {'enum': ['書店', '美術館']}, 'maxItems': 2},
}


class OpenAIIntentProvider:
    def interpret(self, text):
        payload = {
            'model': os.environ['NODE_LLM_MODEL'],
            'store': False,
            'max_completion_tokens': 350,
            'messages': [
                {'role': 'system', 'content': 'Classify the user text into the provided NODE travel intent schema. '
                 'Return null kind if unclear. Only extract explicit constraints. '
                 'Mark explicitDeadline when the user specifies a clock time. Never generate travel facts or actions.'},
                {'role': 'user', 'content': text},
            ],
            'response_format': {'type': 'json_schema', 'json_schema': {
                'name': 'node_intent', 'strict': True, 'schema': {
                    'type': 'object', 'properties': SCHEMA,
                    'required': list(SCHEMA), 'additionalProperties': False,
                },
            }},
        }
        request = Request('https://api.openai.com/v1/chat/completions',
                          data=json.dumps(payload).encode(),
                          headers={'Content-Type': 'application/json',
                                   'Authorization': 'Bearer ' + os.environ['NODE_LLM_API_KEY']})
        with urlopen(request, timeout=5) as response:
            return json.loads(json.loads(response.read(32768))['choices'][0]['message']['content'])


def configured():
    return bool(os.getenv('NODE_LLM_MODEL') and os.getenv('NODE_LLM_API_KEY'))


_lock = Lock()
_last_call = float('-inf')


def classify(text, provider=None):
    global _last_call
    if provider is not None:
        return provider.interpret(text)
    if not configured() or not _lock.acquire(blocking=False):
        return None
    try:
        now = monotonic()
        if now - _last_call < 2:
            return None
        _last_call = now
        return OpenAIIntentProvider().interpret(text)
    finally:
        _lock.release()
