from fastapi import APIRouter

from app.run.model import Documents
from app.run.service import demo_documents

router = APIRouter(tags=["demo"])


@router.get("/demo", response_model=Documents)
def get_demo() -> Documents:
    """Synthetic data room of a fictional SAS. Every company, person and number in it is made up."""
    return demo_documents()
