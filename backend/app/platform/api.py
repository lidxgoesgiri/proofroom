from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.checkpoint.handler import router as checkpoint_router
from app.demo.handler import router as demo_router
from app.platform.config import RULES_VERSION, VERSION, Settings, get_settings
from app.platform.llm.router import Router, model_status
from app.run.handler import router as run_router


class ModelStatus(BaseModel):
    model: str
    status: str  # ok | limited
    reset_at: str | None = None


class Health(BaseModel):
    status: str
    version: str
    mode: str
    rules_version: str
    models: list[ModelStatus]


health_router = APIRouter(tags=["health"])


@health_router.get("/health", response_model=Health)
def health(settings: Settings = Depends(get_settings)) -> Health:
    router = Router(settings)
    models = [ModelStatus(**m) for m in model_status([s.label for s in router.steps()])]
    return Health(status="ok", version=VERSION, mode=router.mode, rules_version=RULES_VERSION, models=models)


api = APIRouter(prefix="/api/v1")
for r in (health_router, demo_router, run_router, checkpoint_router):
    api.include_router(r)
