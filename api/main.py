from contextlib import asynccontextmanager

from fastapi import FastAPI

from api.db import pool
from api.routers import games, leaderboards, players, teams


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool.open()
    yield
    pool.close()


app = FastAPI(title="NHL Analytics API", lifespan=lifespan)

app.include_router(teams.router)
app.include_router(players.router)
app.include_router(games.router)
app.include_router(leaderboards.router)


@app.get("/health", tags=["meta"])
def health() -> dict:
    with pool.connection() as conn:
        conn.execute("select 1")
    return {"status": "ok"}
