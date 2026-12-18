import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest

from jwt_security_check import b64url_decode, mutate_alg_none, mutate_payload_role, mutate_signature


def _token():
    import base64, json
    def enc(obj):
        return base64.urlsafe_b64encode(json.dumps(obj, separators=(',', ':')).encode()).decode().rstrip('=')
    return f"{enc({'alg':'HS256','typ':'JWT'})}.{enc({'sub':'u','roles':['STUDENT']})}.signature"


def test_mutate_signature_changes_only_signature():
    token = _token()
    mutated = mutate_signature(token)
    assert mutated.split('.')[0:2] == token.split('.')[0:2]
    assert mutated.split('.')[2] != token.split('.')[2]


def test_mutate_payload_role_to_admin_without_resigning():
    token = _token()
    mutated = mutate_payload_role(token)
    payload = b64url_decode(mutated.split('.')[1])
    assert payload['roles'] == ['ADMIN']
    assert mutated.split('.')[2] == token.split('.')[2]


def test_mutate_alg_none():
    mutated = mutate_alg_none(_token())
    assert b64url_decode(mutated.split('.')[0])['alg'] == 'none'


def test_invalid_token_raises():
    with pytest.raises(ValueError):
        mutate_payload_role('not-a-jwt')
