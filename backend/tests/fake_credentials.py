"""Credential-shaped values for the tests that check secrets never reach a log or a script.

TEST-ONLY FAKES. None of these is, or was ever, a real credential. They are put together at run time
so no literal in the source has the shape of a live secret that a secret scanner would report.
"""

USER = "test-user"
PASSWORD = "fake-pw-" + "for-tests"
TOKEN = "fake-token-" + "for-tests"
API_KEY = "fake-key-" + "for-tests"
PROXY_HOST = "proxy.example.test"


def proxy_url(port=8080, host=PROXY_HOST):
    """A proxy address carrying the fake user and password, the form a corporate HTTPS_PROXY takes."""
    return "http://" + USER + ":" + PASSWORD + "@" + host + ":" + str(port)
