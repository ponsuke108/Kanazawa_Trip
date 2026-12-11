-- （v30、K81）I-52 タグを4つのまとまり・16個に組み直す（要件定義書 9.2）
-- 見どころ（spot）、誰と（companion）、旅のしかた（style）、天気（weather）。
-- 今のプランのタグの移し方（9.2）：
--   名前だけ変える：歴史→寺社・史跡、景観→庭園・自然、食事→グルメ、時短→半日で回る、コスパ→お金をかけない、雨→雨の日
--   まとめる：くつろぎ→ゆったり
--   外す：写真、くつろぎ、曇り。id 4・8・11 は外したあとに、町並み、工芸・アート、カフェ・甘味に使い回す
-- 2回実行してもエラーにならないように書く（2回目は、移し方の部分が何もしない）

-- ============================================================
-- 1. tag_group の制約を外す（v29 までは theme と weather だけ）
-- ============================================================

do $$
declare
  c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.tags'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%tag_group%'
  loop
    execute format('alter table public.tags drop constraint %I', c);
  end loop;
end $$;

-- ============================================================
-- 2. 今のプランのタグを移す。id 4・8・11 がまだ v29 までのタグのときだけ行う
-- ============================================================

-- くつろぎ（cozy）が付いたプランに、ゆったり（id 5）を付ける
insert into public.plan_tags (plan_id, tag_id)
select pt.plan_id, 5
from public.plan_tags pt
join public.tags t on t.id = pt.tag_id
where t.slug = 'cozy'
on conflict (plan_id, tag_id) do nothing;

-- 写真（photo）、くつろぎ（cozy）、曇り（cloudy）をプランから外す
delete from public.plan_tags pt
using public.tags t
where t.id = pt.tag_id
  and t.slug in ('photo', 'cozy', 'cloudy');

-- ============================================================
-- 3. タグを16個にする（9.2 の表。sort_order は表の順）
-- ============================================================

insert into public.tags (id, slug, name, tag_group, sort_order) values
  (4, 'townscape', '町並み', 'spot', 1),
  (3, 'history', '寺社・史跡', 'spot', 2),
  (2, 'scenery', '庭園・自然', 'spot', 3),
  (8, 'craft', '工芸・アート', 'spot', 4),
  (1, 'food', 'グルメ', 'spot', 5),
  (11, 'sweets', 'カフェ・甘味', 'spot', 6),
  (12, 'solo', 'ひとり', 'companion', 7),
  (13, 'friends', '友達', 'companion', 8),
  (14, 'couple', 'カップル', 'companion', 9),
  (15, 'family', '家族', 'companion', 10),
  (16, 'classic', '王道', 'style', 11),
  (5, 'relaxed', 'ゆったり', 'style', 12),
  (6, 'quick', '半日で回る', 'style', 13),
  (7, 'budget', 'お金をかけない', 'style', 14),
  (9, 'sunny', '晴れ', 'weather', 15),
  (10, 'rainy', '雨の日', 'weather', 16)
on conflict (id) do update
  set slug = excluded.slug, name = excluded.name,
      tag_group = excluded.tag_group, sort_order = excluded.sort_order;

-- ============================================================
-- 4. tag_group の制約を4つのまとまりで付け直す
-- ============================================================

alter table public.tags
  add constraint tags_tag_group_check
  check (tag_group in ('spot', 'companion', 'style', 'weather'));
