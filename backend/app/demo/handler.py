from fastapi import APIRouter, Depends

from app.platform.config import Settings, get_settings
from app.run.model import DemoResponse
from app.run.service import recorded_demo

router = APIRouter(tags=["demo"])


@router.get("/demo", response_model=DemoResponse)
def get_demo(settings: Settings = Depends(get_settings)) -> DemoResponse:
    """Synthetic data room of a fictional SAS plus a recorded, signed run of it (usage.mode = "recorded")."""
    return recorded_demo(settings)
