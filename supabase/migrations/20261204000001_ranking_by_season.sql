-- （v25、K76）I-47 季節のランキング（BR-11、10.x getRanking、9.3）
-- その季節の月（年は問わない。日本の時間）に付いたいいねの数が多い順に、公開中のプランを返す。
-- 同数なら、全期間のいいね数、公開日時が新しい順、プランID。その季節のいいねが0件のプランは出さない。
-- 2回実行してもエラーにならないように書く

create or replace function public.ranking_by_season(
  p_months int[],
  p_limit int default 20
)
returns table (
  id uuid,
  user_id uuid,
  title text,
  status text,
  source_plan_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  published_at timestamptz,
  author_name text,
  like_count int,
  spot_count int,
  has_minor_spot boolean,
  spot_names text[],
  tag_ids int[],
  cover_image_path text,
  season_like_count int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with season_likes as (
    select l.plan_id, count(*)::int as n
    from public.likes l
    where extract(month from (l.created_at at time zone 'Asia/Tokyo'))::int = any (coalesce(p_months, '{}'))
    group by l.plan_id
  )
  select
    s.id, s.user_id, s.title, s.status, s.source_plan_id, s.created_at, s.updated_at,
    s.published_at, s.author_name, s.like_count, s.spot_count, s.has_minor_spot,
    s.spot_names, s.tag_ids, s.cover_image_path, sl.n as season_like_count
  from public.plan_summaries s
  join season_likes sl on sl.plan_id = s.id
  where s.status = 'published' -- 公開中のプランだけ
  order by sl.n desc, s.like_count desc, s.published_at desc, s.id
  limit least(greatest(p_limit, 1), 100);
$$;

revoke execute on function public.ranking_by_season(int[], int) from public, anon;
grant execute on function public.ranking_by_season(int[], int) to authenticated;
