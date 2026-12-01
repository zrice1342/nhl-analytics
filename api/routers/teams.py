from fastapi import APIRouter

from api.db import pool
from api.schemas import Team

router = APIRouter(prefix="/teams", tags=["teams"])


@router.get("")
def list_teams() -> list[Team]:
    with pool.connection() as conn:
        return conn.execute(
            "select team_id, abbrev, team_name from analytics_marts.dim_teams order by abbrev"
        ).fetchall()
