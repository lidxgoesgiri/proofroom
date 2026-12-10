from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.checkpoint.handler import router as checkpoint_router
from app.demo.handler import router as demo_router
from app.platform.config import VERSION, Settings, get_settings
from app.platform.llm.router import Router
from app.run.handler import router as run_router


class Health(BaseModel):
    status: str
    version: str
    mode: str


health_router = APIRouter(tags=["health"])


@health_router.get("/health", response_model=Health)
def health(settings: Settings = Depends(get_settings)) -> Health:
    return Health(status="ok", version=VERSION, mode=Router(settings).mode)


api = APIRouter(prefix="/api/v1")
for r in (health_router, demo_router, run_router, checkpoint_router):
    api.include_router(r)
