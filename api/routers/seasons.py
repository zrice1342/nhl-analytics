from fastapi import APIRouter

from api.schemas import SeasonInfo
from api.seasons import available_seasons

router = APIRouter(prefix="/seasons", tags=["seasons"])


@router.get("")
def list_seasons() -> list[SeasonInfo]:
    """Seasons with data, newest first. The first one is the default everywhere."""
    return available_seasons()
