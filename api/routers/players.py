from fastapi import APIRouter, HTTPException

from api.db import pool
from api.schemas import Player

router = APIRouter(prefix="/players", tags=["players"])


@router.get("/{player_id}")
def get_player(player_id: int) -> Player:
    with pool.connection() as conn:
        row = conn.execute(
            """
            select
                p.player_id,
                p.player_name,
                p.position,
                p.is_goalie,
                p.sweater_number,
                p.current_team_id,
                t.abbrev as current_team_abbrev,
                p.first_game_date,
                p.last_game_date
            from analytics_marts.dim_players p
            join analytics_marts.dim_teams t on t.team_id = p.current_team_id
            where p.player_id = %s
            """,
            (player_id,),
        ).fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Player not found")
    return row
