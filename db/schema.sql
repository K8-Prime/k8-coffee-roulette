-- K8 Coffee Roulette schema (idempotent). Applied by `npm run db:setup`.

create table if not exists rounds (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  status      text not null check (status in ('OPEN', 'LOCKED', 'DRAWN')),
  created_at  timestamptz not null default now(),
  locked_at   timestamptz,
  drawn_at    timestamptz,
  payer1      text,
  payer2      text
);

create table if not exists orders (
  id          uuid primary key default gen_random_uuid(),
  round_id    uuid not null references rounds(id) on delete cascade,
  person      text not null,
  device_id   text,
  items       jsonb not null default '[]'::jsonb,
  no_drink    boolean not null default false,
  updated_at  timestamptz not null default now(),
  unique (round_id, person)
);

create table if not exists price_overrides (
  key    text primary key,
  price  integer not null
);

create table if not exists races (
  round_id      uuid primary key references rounds(id) on delete cascade,
  finish_order  jsonb not null,
  script        jsonb not null,
  created_at    timestamptz not null default now()
);

-- Race options (added with the race options feature; idempotent)
alter table rounds
  add column if not exists exclude_no_drink boolean not null default true,
  add column if not exists exclude_last_payers boolean not null default false;
alter table races
  add column if not exists options jsonb not null default '{}'::jsonb,
  add column if not exists excluded jsonb not null default '[]'::jsonb;
