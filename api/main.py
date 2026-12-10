import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.db import pool
from api.routers import feed, games, leaderboards, players, seasons, teams


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool.open()
    yield
    pool.close()


app = FastAPI(title="HockeygDB API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("API_CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.include_router(teams.router)
app.include_router(players.router)
app.include_router(games.router)
app.include_router(leaderboards.router)
app.include_router(seasons.router)
app.include_router(feed.router)


@app.get("/health", tags=["meta"])
def health() -> dict:
    with pool.connection() as conn:
        conn.execute("select 1")
    return {"status": "ok"}


@app.get("/ping", tags=["meta"])
def ping() -> dict:
    """Keep-warm check for Render: answers without touching the database, so pinging it
    every few minutes doesn't keep Neon awake too (/health does)."""
    return {"status": "ok"}
