-- （v28、K79）I-50 ログインしなくても見られるようにする（ゲスト）
-- 要件定義書 3章、BR-14、9.4。ゲスト（anon）には、ゲストが見られるものを読むことだけを許す。
-- 作る・変える・消すは、いまと同じくログインユーザー（authenticated）だけ。
-- likes と profiles のテーブルそのものは anon に読ませず、いいねの数と作成者の表示名だけが出るようにする。
-- 2回実行してもエラーにならないように書く

-- ============================================================
-- いいねの数（9.4）。likes を anon に読ませずに数だけを返す
-- 公開中のプランか、自分のプランだけ数える（下書きの数は他人に出さない）
-- ============================================================

create or replace function public.plan_like_count(p_plan_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
  from public.likes l
  where l.plan_id = p_plan_id
    and exists (
      select 1 from public.plans p
      where p.id = p_plan_id
        and (p.status = 'published' or p.user_id = (select auth.uid()))
    );
$$;
revoke execute on function public.plan_like_count(uuid) from public;
grant execute on function public.plan_like_count(uuid) to anon, authenticated;

-- 季節のランキング用：その月に付いたいいねの数を、公開中のプランごとに返す（BR-11）
create or replace function public.season_like_counts(p_months int[])
returns table (plan_id uuid, n int)
language sql
stable
security definer
set search_path = ''
as $$
  select l.plan_id, count(*)::int as n
  from public.likes l
  join public.plans p on p.id = l.plan_id and p.status = 'published'
  where extract(month from (l.created_at at time zone 'Asia/Tokyo'))::int = any (coalesce(p_months, '{}'))
  group by l.plan_id;
$$;
revoke execute on function public.season_like_counts(int[]) from public;
grant execute on function public.season_like_counts(int[]) to anon, authenticated;

-- ============================================================
-- ビュー plan_summaries（9.3）：いいねの数を plan_like_count から取る（列は同じ）
-- ============================================================

create or replace view public.plan_summaries
with (security_invoker = true)
as
select
  p.id,
  p.user_id,
  p.title,
  p.status,
  p.source_plan_id,
  p.created_at,
  p.updated_at,
  p.published_at,
  pr.display_name as author_name,
  public.plan_like_count(p.id) as like_count,
  (select count(*)::int from public.plan_blocks b
    where b.plan_id = p.id and b.block_type = 'spot') as spot_count,
  -- BR-02：定番以外（minor）のスポットが1つ以上あれば true。起点（hub）は数えない
  exists (
    select 1 from public.plan_blocks b
    join public.spots s on s.id = b.spot_id
    where b.plan_id = p.id and s.spot_type = 'minor'
  ) as has_minor_spot,
  coalesce((
    select array_agg(s.name order by b.position)
    from public.plan_blocks b
    join public.spots s on s.id = b.spot_id
    where b.plan_id = p.id
  ), '{}'::text[]) as spot_names,
  coalesce((
    select array_agg(pt.tag_id order by pt.tag_id)
    from public.plan_tags pt
    where pt.plan_id = p.id
  ), '{}'::int[]) as tag_ids,
  (
    select b.image_path from public.plan_blocks b
    where b.plan_id = p.id and b.image_path is not null
    order by b.position
    limit 1
  ) as cover_image_path
from public.plans p
join public.profiles pr on pr.id = p.user_id;

grant select on public.plan_summaries to anon, authenticated;

-- ============================================================
-- RPC ranking_by_season：季節のいいねを season_like_counts から取る（中身の決まりは同じ）
-- ============================================================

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
  select
    s.id, s.user_id, s.title, s.status, s.source_plan_id, s.created_at, s.updated_at,
    s.published_at, s.author_name, s.like_count, s.spot_count, s.has_minor_spot,
    s.spot_names, s.tag_ids, s.cover_image_path, sl.n as season_like_count
  from public.plan_summaries s
  join public.season_like_counts(p_months) sl on sl.plan_id = s.id
  where s.status = 'published' -- 公開中のプランだけ
  order by sl.n desc, s.like_count desc, s.published_at desc, s.id
  limit least(greatest(p_limit, 1), 100);
$$;

-- ============================================================
-- 読む RPC と、ビューやポリシーの中で使う関数を anon にも許す（9.4）
-- ============================================================

grant execute on function public.search_plans(int[], int, int) to anon;
grant execute on function public.ranking_by_season(int[], int) to anon;
grant execute on function public.active_campaign_id(int) to anon;
grant execute on function public.jst_today() to anon;
-- get_shared_plan は v11 から anon に許している

-- ============================================================
-- テーブルの権限（9.4）。anon は読むだけ。列を絞るものは、表全体の読む権限を外してから列ごとに許す
-- ============================================================

revoke insert, update, delete, truncate, references, trigger on
  public.profiles, public.spots, public.tags, public.plans, public.plan_blocks, public.plan_tags,
  public.likes, public.spot_posts, public.spot_post_images, public.shops, public.campaigns
from anon;

-- likes：誰が押したかは読ませない（数は plan_like_count で出す）
revoke select on public.likes from anon;

-- profiles：表示名だけ（role は読ませない）
revoke select on public.profiles from anon;
grant select (id, display_name) on public.profiles to anon;

-- plans：共有の合言葉（share_token）は読ませない
revoke select on public.plans from anon;
grant select (id, user_id, title, status, source_plan_id, created_at, updated_at, published_at)
  on public.plans to anon;

-- shops：名前と紹介とスポット（持ち主は読ませない）
revoke select on public.shops from anon;
grant select (id, spot_id, name, introduction, status) on public.shops to anon;

grant select on public.spots, public.tags, public.plan_blocks, public.plan_tags,
  public.spot_posts, public.spot_post_images, public.campaigns to anon;
grant select on public.spot_summaries to anon;

-- ============================================================
-- RLS（9.4）。anon 用のポリシーを足す（authenticated のポリシーは変えない）
-- ============================================================

drop policy if exists spots_select_anon on public.spots;
create policy spots_select_anon on public.spots for select to anon using (true);

drop policy if exists tags_select_anon on public.tags;
create policy tags_select_anon on public.tags for select to anon using (true);

-- 公開中のプランだけ
drop policy if exists plans_select_anon on public.plans;
create policy plans_select_anon on public.plans
  for select to anon using (status = 'published');

drop policy if exists plan_blocks_select_anon on public.plan_blocks;
create policy plan_blocks_select_anon on public.plan_blocks
  for select to anon
  using (exists (select 1 from public.plans p where p.id = plan_id and p.status = 'published'));

drop policy if exists plan_tags_select_anon on public.plan_tags;
create policy plan_tags_select_anon on public.plan_tags
  for select to anon
  using (exists (select 1 from public.plans p where p.id = plan_id and p.status = 'published'));

-- 表示名は、公開中のプランか、表示中の投稿を書いた人のものだけ
drop policy if exists profiles_select_anon on public.profiles;
create policy profiles_select_anon on public.profiles
  for select to anon
  using (
    exists (select 1 from public.plans p where p.user_id = profiles.id and p.status = 'published')
    or exists (select 1 from public.spot_posts sp where sp.user_id = profiles.id and not sp.is_hidden)
  );

-- 非表示でない投稿と、その写真
drop policy if exists spot_posts_select_anon on public.spot_posts;
create policy spot_posts_select_anon on public.spot_posts
  for select to anon using (not is_hidden);

drop policy if exists spot_post_images_select_anon on public.spot_post_images;
create policy spot_post_images_select_anon on public.spot_post_images
  for select to anon
  using (exists (select 1 from public.spot_posts p where p.id = post_id and not p.is_hidden));

-- 営業中のお店
drop policy if exists shops_select_anon on public.shops;
create policy shops_select_anon on public.shops
  for select to anon using (status = 'active');

-- いまキャンペーン中のもの（active で期間中、お店も active。BR-27）
drop policy if exists campaigns_select_anon on public.campaigns;
create policy campaigns_select_anon on public.campaigns
  for select to anon
  using (
    status = 'active'
    and (select public.jst_today()) between starts_on and ends_on
    and exists (select 1 from public.shops s where s.id = shop_id and s.status = 'active')
  );
