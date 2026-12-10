from fastapi import APIRouter, Depends

from app.checkpoint import service
from app.checkpoint.model import ExportRequest, ExportResult
from app.platform.config import Settings, get_settings

router = APIRouter(tags=["checkpoint"])


@router.post("/exports", response_model=ExportResult)
def create_export(body: ExportRequest, settings: Settings = Depends(get_settings)) -> ExportResult:
    return service.export(body.run, body.decisions, settings.hmac_secret)
