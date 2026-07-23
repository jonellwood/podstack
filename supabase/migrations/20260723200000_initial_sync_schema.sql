create table public.podcasts (
  id text primary key,
  feed_url text not null unique,
  resolved_feed_url text not null,
  title text not null,
  author text not null default '',
  description text not null default '',
  artwork_url text,
  website_url text,
  language text,
  explicit boolean,
  last_refreshed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.episodes (
  id text primary key,
  podcast_id text not null references public.podcasts(id) on delete cascade,
  identity_key text not null,
  guid text,
  title text not null,
  description_html text not null default '',
  published_at timestamptz not null,
  duration_seconds integer,
  enclosure_url text not null,
  enclosure_type text,
  episode_type text check (episode_type in ('full', 'trailer', 'bonus')),
  season_number integer,
  episode_number integer,
  artwork_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (podcast_id, identity_key)
);

create table public.subscriptions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  podcast_id text not null references public.podcasts(id) on delete cascade,
  mode text not null check (mode in ('binge', 'current')),
  status text not null check (status in ('active', 'accumulating', 'caught-up', 'archived')),
  start_episode_id text references public.episodes(id) on delete set null,
  start_published_at timestamptz,
  playback_speed numeric not null default 1,
  skip_intro_seconds integer not null default 0,
  skip_outro_seconds integer not null default 0,
  completion_percent numeric not null default 0.9,
  include_trailers boolean not null default false,
  include_bonus boolean not null default true,
  post_catch_up_mode text not null default 'ask'
    check (post_catch_up_mode in ('ask', 'continue', 'accumulate')),
  accumulation_rule text not null default 'manual'
    check (accumulation_rule in ('manual', 'count', 'days')),
  accumulation_value integer not null default 3,
  caught_up_at timestamptz,
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, podcast_id)
);

create table public.episode_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  episode_id text not null references public.episodes(id) on delete cascade,
  progress_seconds numeric not null default 0,
  duration_seconds_observed numeric,
  played boolean not null default false,
  completed_at timestamptz,
  excluded boolean not null default false,
  starred boolean,
  downloaded boolean,
  last_played_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

create table public.queue_items (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  episode_id text not null references public.episodes(id) on delete cascade,
  position numeric not null,
  lane text not null check (lane in ('binge', 'current', 'manual')),
  source text not null check (source in ('binge-refill', 'current-policy', 'manual')),
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, episode_id)
);

create table public.devices (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_name text not null,
  platform text not null,
  last_seen_at timestamptz not null default now(),
  last_sync_cursor bigint not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.sync_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  entity_type text not null,
  entity_id text not null,
  operation text not null check (operation in ('upsert', 'delete')),
  payload jsonb,
  client_timestamp timestamptz not null,
  server_timestamp timestamptz not null default now(),
  foreign key (user_id, device_id) references public.devices(user_id, id) on delete cascade
);

create index subscriptions_user_updated_idx on public.subscriptions(user_id, updated_at);
create index episode_state_user_updated_idx on public.episode_state(user_id, updated_at);
create index queue_items_user_position_idx on public.queue_items(user_id, position);
create index sync_events_user_cursor_idx on public.sync_events(user_id, id);

alter table public.podcasts enable row level security;
alter table public.episodes enable row level security;
alter table public.subscriptions enable row level security;
alter table public.episode_state enable row level security;
alter table public.queue_items enable row level security;
alter table public.devices enable row level security;
alter table public.sync_events enable row level security;

grant select on public.podcasts, public.episodes to authenticated;
grant select, insert, update, delete on
  public.subscriptions, public.episode_state, public.queue_items, public.devices, public.sync_events
  to authenticated;
grant usage, select on sequence public.sync_events_id_seq to authenticated;

create policy "authenticated users read podcast metadata"
on public.podcasts for select to authenticated using (true);
create policy "authenticated users read episode metadata"
on public.episodes for select to authenticated using (true);

create policy "users read own subscriptions"
on public.subscriptions for select to authenticated
using ((select auth.uid()) = user_id);
create policy "users insert own subscriptions"
on public.subscriptions for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "users update own subscriptions"
on public.subscriptions for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "users delete own subscriptions"
on public.subscriptions for delete to authenticated
using ((select auth.uid()) = user_id);

create policy "users read own episode state"
on public.episode_state for select to authenticated
using ((select auth.uid()) = user_id);
create policy "users insert own episode state"
on public.episode_state for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "users update own episode state"
on public.episode_state for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "users delete own episode state"
on public.episode_state for delete to authenticated
using ((select auth.uid()) = user_id);

create policy "users read own queue"
on public.queue_items for select to authenticated
using ((select auth.uid()) = user_id);
create policy "users insert own queue"
on public.queue_items for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "users update own queue"
on public.queue_items for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "users delete own queue"
on public.queue_items for delete to authenticated
using ((select auth.uid()) = user_id);

create policy "users read own devices"
on public.devices for select to authenticated
using ((select auth.uid()) = user_id);
create policy "users insert own devices"
on public.devices for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "users update own devices"
on public.devices for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "users delete own devices"
on public.devices for delete to authenticated
using ((select auth.uid()) = user_id);

create policy "users read own sync events"
on public.sync_events for select to authenticated
using ((select auth.uid()) = user_id);
create policy "users insert own sync events"
on public.sync_events for insert to authenticated
with check ((select auth.uid()) = user_id);
