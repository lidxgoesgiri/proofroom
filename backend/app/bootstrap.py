import os

from fastapi import FastAPI

from app.platform import apperr, middleware
from app.platform.api import api
from app.platform.config import VERSION, get_settings

_HOSTED = ("VERCEL", "RENDER", "FLY_APP_NAME", "RAILWAY_ENVIRONMENT", "K_SERVICE")


def create_app() -> FastAPI:
    hosted = any(os.getenv(v) for v in _HOSTED) or os.getenv("PROOFROOM_ENV") == "production"
    if hosted and len(os.getenv("HMAC_SECRET", "")) < 32:
        # The dev default is public in the repo; with it anyone could forge a signed run and skip the gate.
        raise RuntimeError("Set HMAC_SECRET (32+ random characters) in the Vercel project environment.")
    app = FastAPI(title="Proofroom API", version=VERSION,
                  description="AI reads. Code checks. You decide. Contract: api/openapi.yaml")
    middleware.install(app, get_settings())
    apperr.install(app)
    app.include_router(api)
    return app
