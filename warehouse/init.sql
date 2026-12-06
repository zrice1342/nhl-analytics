-- Everything a fresh warehouse needs before the pipeline runs: the tables load.py and
-- ml/xg/train.py write to, and the role dbt grants the serving tables to. dbt creates
-- every other schema itself.
--
-- Used by the nightly GitHub Actions job (psql -f), and by docker-compose, which runs it
-- once when a new local container starts with an empty volume.

-- Neon's read-only API role; dbt's grants name it, so it must exist here too (nologin:
-- nobody connects to the warehouse as it)
create role api_reader nologin;

create schema raw;
create schema ml;

-- One row per API response, kept as fetched. (key, fetched_at) is unique so reloading
-- the same file is a no-op and a re-fetch of a corrected game is a new row.
create table raw.score (
    id              bigint generated always as identity primary key,
    score_date      date        not null,
    payload         jsonb       not null,
    source_url      text        not null,
    http_status     smallint    not null,
    response_bytes  integer,
    fetched_at      timestamptz not null,
    loaded_at       timestamptz not null default now(),
    unique (score_date, fetched_at)
);

create table raw.boxscore (
    id              bigint generated always as identity primary key,
    game_id         bigint      not null,
    payload         jsonb       not null,
    source_url      text        not null,
    http_status     smallint    not null,
    response_bytes  integer,
    fetched_at      timestamptz not null,
    loaded_at       timestamptz not null default now(),
    unique (game_id, fetched_at)
);

create table raw.play_by_play (
    id              bigint generated always as identity primary key,
    game_id         bigint      not null,
    payload         jsonb       not null,
    source_url      text,
    http_status     smallint,
    response_bytes  integer,
    fetched_at      timestamptz not null,
    loaded_at       timestamptz not null default now(),
    unique (game_id, fetched_at)
);

create table raw.shifts (
    id              bigint generated always as identity primary key,
    game_id         bigint      not null,
    payload         jsonb       not null,
    source_url      text,
    http_status     smallint,
    response_bytes  integer,
    fetched_at      timestamptz not null,
    loaded_at       timestamptz not null default now(),
    unique (game_id, fetched_at)
);

-- xG model output (ml/xg/train.py --write replaces it each run)
create table ml.shot_xg (
    game_id         bigint           not null,
    event_id        integer          not null,
    xg              double precision not null check (xg >= 0 and xg <= 1),
    model_version   text             not null,
    scored_at       timestamptz      not null default now(),
    primary key (game_id, event_id)
);
