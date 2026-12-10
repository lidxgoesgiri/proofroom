from fastapi import FastAPI

from app.platform import apperr, middleware
from app.platform.api import api
from app.platform.config import VERSION, get_settings


def create_app() -> FastAPI:
    app = FastAPI(title="Proofroom API", version=VERSION,
                  description="AI reads. Code checks. You decide. Contract: api/openapi.yaml")
    middleware.install(app, get_settings())
    apperr.install(app)
    app.include_router(api)
    return app
