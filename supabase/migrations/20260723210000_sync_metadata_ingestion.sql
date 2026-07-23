create or replace function public.ingest_podcast_metadata(
  podcast_payload jsonb,
  episode_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  insert into public.podcasts (
    id, feed_url, resolved_feed_url, title, author, description, artwork_url,
    website_url, language, explicit, last_refreshed_at, created_at, updated_at
  )
  select
    item.id, item.feed_url, item.resolved_feed_url, item.title, item.author,
    item.description, item.artwork_url, item.website_url, item.language,
    item.explicit, item.last_refreshed_at, item.created_at, item.updated_at
  from pg_catalog.jsonb_to_record(podcast_payload) as item(
    id text,
    feed_url text,
    resolved_feed_url text,
    title text,
    author text,
    description text,
    artwork_url text,
    website_url text,
    language text,
    explicit boolean,
    last_refreshed_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do update set
    feed_url = excluded.feed_url,
    resolved_feed_url = excluded.resolved_feed_url,
    title = excluded.title,
    author = excluded.author,
    description = excluded.description,
    artwork_url = excluded.artwork_url,
    website_url = excluded.website_url,
    language = excluded.language,
    explicit = excluded.explicit,
    last_refreshed_at = excluded.last_refreshed_at,
    updated_at = excluded.updated_at
  where excluded.updated_at > public.podcasts.updated_at;

  insert into public.episodes (
    id, podcast_id, identity_key, guid, title, description_html, published_at,
    duration_seconds, enclosure_url, enclosure_type, episode_type, season_number,
    episode_number, artwork_url, created_at, updated_at
  )
  select
    item.id, item.podcast_id, item.identity_key, item.guid, item.title,
    item.description_html, item.published_at, item.duration_seconds,
    item.enclosure_url, item.enclosure_type, item.episode_type,
    item.season_number, item.episode_number, item.artwork_url,
    item.created_at, item.updated_at
  from pg_catalog.jsonb_to_recordset(coalesce(episode_payload, '[]'::jsonb)) as item(
    id text,
    podcast_id text,
    identity_key text,
    guid text,
    title text,
    description_html text,
    published_at timestamptz,
    duration_seconds integer,
    enclosure_url text,
    enclosure_type text,
    episode_type text,
    season_number integer,
    episode_number integer,
    artwork_url text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do update set
    podcast_id = excluded.podcast_id,
    identity_key = excluded.identity_key,
    guid = excluded.guid,
    title = excluded.title,
    description_html = excluded.description_html,
    published_at = excluded.published_at,
    duration_seconds = excluded.duration_seconds,
    enclosure_url = excluded.enclosure_url,
    enclosure_type = excluded.enclosure_type,
    episode_type = excluded.episode_type,
    season_number = excluded.season_number,
    episode_number = excluded.episode_number,
    artwork_url = excluded.artwork_url,
    updated_at = excluded.updated_at
  where excluded.updated_at > public.episodes.updated_at;
end;
$$;

revoke all on function public.ingest_podcast_metadata(jsonb, jsonb) from public, anon;
grant execute on function public.ingest_podcast_metadata(jsonb, jsonb) to authenticated;
