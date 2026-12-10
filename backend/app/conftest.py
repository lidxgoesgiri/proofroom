import pytest

from app.platform import ratelimit
from app.platform.llm import router


@pytest.fixture(autouse=True)
def _fresh_limits():
    """Rate-limit and model-quota memory are per process; tests must not leak them into each other."""
    ratelimit._hits.clear()
    router._LIMITED.clear()
    yield
