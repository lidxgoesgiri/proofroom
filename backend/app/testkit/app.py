from fastapi.testclient import TestClient

from app.main import app


def client(**kw) -> TestClient:
    return TestClient(app, **kw)
