from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel

from api.db import pool


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool.open()
    yield
    pool.close()


app = FastAPI(title="NHL Analytics API", lifespan=lifespan)


class Team(BaseModel):
    team_id: int
    abbrev: str
    team_name: str


@app.get("/health")
def health() -> dict:
    with pool.connection() as conn:
        conn.execute("select 1")
    return {"status": "ok"}


@app.get("/teams")
def list_teams() -> list[Team]:
    with pool.connection() as conn:
        return conn.execute(
            "select team_id, abbrev, team_name from analytics_marts.dim_teams order by abbrev"
        ).fetchall()
