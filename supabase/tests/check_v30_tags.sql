-- v30 のタグの組み直し（K81、I-52）の確認。最後に rollback するので、データは残らない
-- 実行：20261211000001_tags_regroup.sql を反映したあと、Supabase の SQL Editor に貼り付けて実行する（または psql）
-- 結果の各行の ok がすべて true なら成功
-- SQL Editor では一時テーブル（temp table）が見えないことがあるため、確認用の表は public に作り、rollback で消す
begin;

drop table if exists public.zz_check_results;
create table public.zz_check_results (no serial, name text, ok boolean, detail text);

-- 9.2 の16個（id、まとまり、名前、slug、並び順）
insert into public.zz_check_results (name, ok, detail)
select 'タグは16個で、9.2 の表と同じ', count(*) = 16 and count(*) filter (where ok) = 16,
  count(*) filter (where ok)::text || '/' || count(*)::text
from (
  select t.id, (t.tag_group, t.name, t.slug, t.sort_order) = (e.g, e.n, e.s, e.o) as ok
  from public.tags t
  join (values
    (4, 'spot', '町並み', 'townscape', 1),
    (3, 'spot', '寺社・史跡', 'history', 2),
    (2, 'spot', '庭園・自然', 'scenery', 3),
    (8, 'spot', '工芸・アート', 'craft', 4),
    (1, 'spot', 'グルメ', 'food', 5),
    (11, 'spot', 'カフェ・甘味', 'sweets', 6),
    (12, 'companion', 'ひとり', 'solo', 7),
    (13, 'companion', '友達', 'friends', 8),
    (14, 'companion', 'カップル', 'couple', 9),
    (15, 'companion', '家族', 'family', 10),
    (16, 'style', '王道', 'classic', 11),
    (5, 'style', 'ゆったり', 'relaxed', 12),
    (6, 'style', '半日で回る', 'quick', 13),
    (7, 'style', 'お金をかけない', 'budget', 14),
    (9, 'weather', '晴れ', 'sunny', 15),
    (10, 'weather', '雨の日', 'rainy', 16)
  ) as e(id, g, n, s, o) on e.id = t.id
) x;

insert into public.zz_check_results (name, ok, detail)
select 'v29 までのタグ（写真、くつろぎ、曇り）は残っていない',
  count(*) = 0, count(*)::text
from public.tags where slug in ('photo', 'cozy', 'cloudy');

insert into public.zz_check_results (name, ok, detail)
select 'tag_group に4つのまとまり以外は入れられない', r <> 'ok', r
from (
  select case when exists (
    select 1 from pg_constraint
    where conrelid = 'public.tags'::regclass and conname = 'tags_tag_group_check'
      and pg_get_constraintdef(oid) like '%companion%'
  ) then 'blocked' else 'ok' end as r
) x;

insert into public.zz_check_results (name, ok, detail)
select 'plan_tags は、どれも16個のタグのどれかを指している',
  count(*) = 0, count(*)::text
from public.plan_tags pt
where not exists (select 1 from public.tags t where t.id = pt.tag_id);

select no, ok, name, detail from public.zz_check_results order by no;
select bool_and(ok) as all_ok from public.zz_check_results;

rollback;
