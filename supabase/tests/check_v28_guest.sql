-- v28 のゲスト（K79、I-50）の確認。最後に rollback するので、データは残らない
-- 実行：Supabase の SQL Editor に貼り付けて実行する（または psql）
-- 結果の各行の ok がすべて true なら成功
-- SQL Editor では一時テーブル（temp table）が見えないことがあるため、確認用の表と関数は public に作り、rollback で消す
begin;

drop table if exists public.zz_check_results;
drop table if exists public.zz_check_ids;
drop function if exists public.zz_check_try(text);
delete from auth.users
 where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2',
              '00000000-0000-0000-0000-0000000000c3');

-- 利用者を3人作る（登録時のトリガーで profiles ができる）
-- 太郎：公開中のプランと下書きを持つ。花子：表示中の投稿を持つ。次郎：非表示の投稿だけを持つ
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'taro-v28@example.com', '{"display_name": "確認太郎"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'hanako-v28@example.com', '{"display_name": "確認花子"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'jiro-v28@example.com', '{"display_name": "確認次郎"}');

create table public.zz_check_results (no serial, name text, ok boolean, detail text);
grant all on public.zz_check_results to authenticated, anon;
grant all on sequence public.zz_check_results_no_seq to authenticated, anon;
create table public.zz_check_ids (name text primary key, id text);
grant all on public.zz_check_ids to authenticated, anon;

create function public.zz_check_try(q text) returns text language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
grant execute on function public.zz_check_try(text) to authenticated, anon;

-- ============================================================
-- データを用意する
-- ============================================================

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
set local role authenticated;

insert into public.zz_check_ids select 'pub', public.save_plan(jsonb_build_object(
  'id', null, 'title', 'ゲストの確認', 'status', 'published', 'source_plan_id', null,
  'tag_ids', '[1]'::jsonb,
  'blocks', '[{"type":"spot","spot_id":1,"transport_mode":null},{"type":"spot","spot_id":2,"transport_mode":"walk"}]'::jsonb));
insert into public.zz_check_ids select 'draft', public.save_plan(jsonb_build_object(
  'id', null, 'title', '下書きの確認', 'status', 'draft', 'source_plan_id', null,
  'tag_ids', '[]'::jsonb, 'blocks', '[{"type":"spot","spot_id":3,"transport_mode":null}]'::jsonb));

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c2';
set local role authenticated;
insert into public.likes (user_id, plan_id)
values ('00000000-0000-0000-0000-0000000000c2', (select id::uuid from public.zz_check_ids where name = 'pub'));

-- 投稿は確認のため直接入れる（ふだんは RPC save_spot_post だけ）
reset role;
insert into public.spot_posts (spot_id, user_id, body, is_hidden) values
  (8, '00000000-0000-0000-0000-0000000000c2', '表示中の投稿', false),
  (8, '00000000-0000-0000-0000-0000000000c3', '非表示の投稿', true);
update public.plans set share_token = 'abcdefghijklmnopqrstuvwxyz0v28ok'
 where id = (select id::uuid from public.zz_check_ids where name = 'pub');

-- ============================================================
-- ゲスト（anon）が読めるもの
-- ============================================================

set local request.jwt.claim.sub = '';
set local role anon;

insert into public.zz_check_results (name, ok, detail)
select 'anon：公開中のプランは読める', count(*) = 1, count(*)::text
from public.plans where id = (select id::uuid from public.zz_check_ids where name = 'pub');

insert into public.zz_check_results (name, ok, detail)
select 'anon：公開中のプランのブロックとタグは読める',
  (select count(*) from public.plan_blocks where plan_id = (select id::uuid from public.zz_check_ids where name = 'pub')) = 2
  and (select count(*) from public.plan_tags where plan_id = (select id::uuid from public.zz_check_ids where name = 'pub')) = 1,
  'blocks/tags';

insert into public.zz_check_results (name, ok, detail)
select 'anon：plan_summaries にいいねの数と作成者の表示名が出る', like_count = 1 and author_name = '確認太郎',
  like_count::text || ' ' || author_name
from public.plan_summaries where id = (select id::uuid from public.zz_check_ids where name = 'pub');

insert into public.zz_check_results (name, ok, detail)
select 'anon：search_plans で公開中のプランが出る', count(*) = 1, count(*)::text
from public.search_plans('{}') where id = (select id::uuid from public.zz_check_ids where name = 'pub');

insert into public.zz_check_results (name, ok, detail)
select 'anon：ranking_by_season に季節のいいねが出る', count(*) = 1 and max(season_like_count) = 1,
  count(*)::text || ' ' || coalesce(max(season_like_count)::text, 'null')
from public.ranking_by_season(array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 100)
where id = (select id::uuid from public.zz_check_ids where name = 'pub');

insert into public.zz_check_results (name, ok, detail)
select 'anon：spot_summaries と spots、tags は読める',
  (select count(*) from public.spot_summaries) > 0 and (select count(*) from public.spots) > 0
  and (select count(*) from public.tags) > 0,
  (select count(*) from public.spot_summaries)::text;

insert into public.zz_check_results (name, ok, detail)
select 'anon：表示中の投稿は読め、非表示の投稿は読めない',
  count(*) filter (where body = '表示中の投稿') = 1 and count(*) filter (where is_hidden) = 0,
  count(*)::text
from public.spot_posts where spot_id = 8 and user_id in
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c3');

insert into public.zz_check_results (name, ok, detail)
select 'anon：表示名は、公開中のプランか表示中の投稿を書いた人だけ',
  count(*) = 2 and bool_and(display_name in ('確認太郎', '確認花子')), string_agg(display_name, ',')
from public.profiles where id in
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2',
   '00000000-0000-0000-0000-0000000000c3');

insert into public.zz_check_results (name, ok, detail)
select 'anon：共有のプランは合言葉で見られる（v11 のまま）', (r ->> 'title') = 'ゲストの確認',
  coalesce(r ->> 'title', 'null')
from (select public.get_shared_plan('abcdefghijklmnopqrstuvwxyz0v28ok') as r) x;

-- ============================================================
-- ゲスト（anon）が読めないもの
-- ============================================================

insert into public.zz_check_results (name, ok, detail)
select 'anon：下書きのプランとそのブロックは読めない',
  (select count(*) from public.plans where id = (select id::uuid from public.zz_check_ids where name = 'draft')) = 0
  and (select count(*) from public.plan_blocks where plan_id = (select id::uuid from public.zz_check_ids where name = 'draft')) = 0,
  'draft';

insert into public.zz_check_results (name, ok, detail)
select 'anon：likes（誰が押したか）は読めない', r <> 'ok', r
from public.zz_check_try('select * from public.likes') r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：profiles の role は読めない', r <> 'ok', r
from public.zz_check_try('select role from public.profiles') r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：共有の合言葉（share_token）は読めない', r <> 'ok', r
from public.zz_check_try('select share_token from public.plans') r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：リストは読めない', r1 <> 'ok' and r2 <> 'ok', r1 || ' / ' || r2
from public.zz_check_try('select * from public.lists') r1, public.zz_check_try('select * from public.list_spots') r2;

insert into public.zz_check_results (name, ok, detail)
select 'anon：申請・特典・管理者の記録は読めない', r1 <> 'ok' and r2 <> 'ok' and r3 <> 'ok',
  r1 || ' / ' || r2 || ' / ' || r3
from public.zz_check_try('select * from public.shop_applications') r1,
     public.zz_check_try('select * from public.campaign_rewards') r2,
     public.zz_check_try('select * from public.admin_actions') r3;

insert into public.zz_check_results (name, ok, detail)
select 'anon：お店の持ち主は読めない', r <> 'ok', r
from public.zz_check_try('select owner_id from public.shops') r;

-- ============================================================
-- ゲスト（anon）は書けない
-- ============================================================

insert into public.zz_check_results (name, ok, detail)
select 'anon：いいねできない', r <> 'ok', r
from public.zz_check_try($q$insert into public.likes (user_id, plan_id) values ('00000000-0000-0000-0000-0000000000c3', (select id::uuid from public.zz_check_ids where name = 'pub'))$q$) r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：save_plan は呼べない', r <> 'ok', r
from public.zz_check_try($q$select public.save_plan('{"id": null, "title": "x", "status": "draft", "tag_ids": [], "blocks": []}')$q$) r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：プランを直接作れない', r <> 'ok', r
from public.zz_check_try($q$insert into public.plans (user_id, title) values ('00000000-0000-0000-0000-0000000000c1', 'x')$q$) r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：公開中のプランを変えられない', r <> 'ok', r
from public.zz_check_try($q$update public.plans set title = '乗っ取り' where status = 'published'$q$) r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：投稿を消せない', r <> 'ok', r
from public.zz_check_try('delete from public.spot_posts') r;

insert into public.zz_check_results (name, ok, detail)
select 'anon：register_spot は呼べない', r <> 'ok', r
from public.zz_check_try($q$select * from public.register_spot('{"osm_ref": "node/1", "name": "x", "lat": 36.57, "lng": 136.66}')$q$) r;

-- ============================================================
-- ログインユーザーの表示は変わらない
-- ============================================================

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c2';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select 'ログイン：plan_summaries のいいねの数は同じ', like_count = 1, like_count::text
from public.plan_summaries where id = (select id::uuid from public.zz_check_ids where name = 'pub');

insert into public.zz_check_results (name, ok, detail)
select 'ログイン：自分が押したいいねは読める', count(*) = 1, count(*)::text
from public.likes where user_id = '00000000-0000-0000-0000-0000000000c2';

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select 'ログイン：自分の下書きは読める', count(*) = 1, count(*)::text
from public.plan_summaries where id = (select id::uuid from public.zz_check_ids where name = 'draft');

reset role;

select no, ok, name, detail from public.zz_check_results order by no;
select bool_and(ok) as all_ok from public.zz_check_results;

rollback;
