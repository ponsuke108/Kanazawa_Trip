-- v28 のお店の申請コード（K78、I-49、IT-17 のデータベースの部分）の確認。最後に rollback するので、データは残らない
-- 実行：Supabase の SQL Editor に貼り付けて実行する（または psql）
-- 結果の各行の ok がすべて true なら成功
-- SQL Editor では一時テーブル（temp table）が見えないことがあるため、確認用の表と関数は public に作り、rollback で消す
begin;

drop table if exists public.zz_check_results;
drop table if exists public.zz_check_ids;
drop function if exists public.zz_check_try(text);
delete from auth.users
 where id in ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000e3',
              '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a3');

-- 管理者、お店役、ほかの利用者、続けて間違える利用者
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d3', 'admin-v28@example.com', '{"display_name": "確認の管理者"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'shop-v28@example.com', '{"display_name": "確認のお店"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'other-v28@example.com', '{"display_name": "確認の他人"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'miss-v28@example.com', '{"display_name": "確認の間違い"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000d3';
-- 確認に使うスポット（8、2、3）にお店があれば、この確認の中だけ外す
delete from public.shops where spot_id in (8, 2, 3);
update public.spots set is_active = true where id in (8, 2, 3);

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
-- 管理者が発行する
-- ============================================================

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d3';
set local role authenticated;

insert into public.zz_check_ids select 'old8', code from public.issue_shop_invite(8);
insert into public.zz_check_ids select 'code8', code from public.issue_shop_invite(8);
insert into public.zz_check_ids select 'code2', code from public.issue_shop_invite(2);
insert into public.zz_check_ids select 'code3', code from public.issue_shop_invite(3);

insert into public.zz_check_results (name, ok, detail)
select '発行：8文字で、0 O 1 I L を使わない', bool_and(id ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$'), string_agg(length(id)::text, ',')
from public.zz_check_ids where name in ('old8', 'code8', 'code2', 'code3');

insert into public.zz_check_results (name, ok, detail)
select '発行：期限は30日', bool_and(expires_at between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour'), count(*)::text
from public.shop_invites where spot_id in (8, 2, 3);

insert into public.zz_check_results (name, ok, detail)
select '発行：元のコードは保存せず、ハッシュだけ', count(*) = 0, count(*)::text
from public.shop_invites i, public.zz_check_ids c
where c.name in ('old8', 'code8', 'code2', 'code3')
  and (i.code_hash = c.id or i.code_hash ilike '%' || c.id || '%');

insert into public.zz_check_results (name, ok, detail)
select '発行し直すと、前のコードは取り消す（未使用の有効なコードは1つ）',
  count(*) filter (where revoked_at is null) = 1 and count(*) filter (where revoked_at is not null) = 1,
  count(*)::text
from public.shop_invites where spot_id = 8;

insert into public.zz_check_results (name, ok, detail)
select '管理者は一覧を読める', count(*) = 4, count(*)::text
from public.shop_invites where spot_id in (8, 2, 3);

-- ============================================================
-- 一般の利用者
-- ============================================================

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select '一般：発行はできない', r like '%FORBIDDEN%', r
from public.zz_check_try('select * from public.issue_shop_invite(2)') r;

insert into public.zz_check_results (name, ok, detail)
select '一般：申請コードの一覧は読めない', count(*) = 0, count(*)::text from public.shop_invites;

insert into public.zz_check_results (name, ok, detail)
select '一般：失敗の記録は読めない', r <> 'ok', r
from public.zz_check_try('select * from public.shop_invite_failures') r;

insert into public.zz_check_results (name, ok, detail)
select '確かめる：違うコードでは何も返らない', count(*) = 0, count(*)::text
from public.check_shop_invite('ZZZZZZZZ');

insert into public.zz_check_results (name, ok, detail)
select '確かめる：取り消した前のコードでは何も返らない', count(*) = 0, count(*)::text
from public.check_shop_invite((select id from public.zz_check_ids where name = 'old8'));

insert into public.zz_check_results (name, ok, detail)
select '確かめる：小文字・空白・ハイフンが入っても通り、スポットが決まる', count(*) = 1 and max(spot_id) = 8,
  coalesce(max(spot_name), 'null')
from public.check_shop_invite(
  (select lower(substr(id, 1, 4)) || '- ' || lower(substr(id, 5)) from public.zz_check_ids where name = 'code8'));

insert into public.zz_check_results (name, ok, detail)
select '確かめる：確かめただけでは使ったことにならない（もう一度通る）', count(*) = 1, count(*)::text
from public.check_shop_invite((select id from public.zz_check_ids where name = 'code8'));

insert into public.zz_check_results (name, ok, detail)
select '申請：違うコードでは申請できない（null が返る）', r is null, coalesce(r::text, 'null')
from (select public.submit_application(jsonb_build_object(
  'invite_code', 'ZZZZZZZZ', 'spot_id', 8, 'shop_name', 'x', 'contact_name', 'x',
  'contact_email', 'x@example.com', 'contact_phone', '0')) as r) x;

insert into public.zz_check_ids
select 'app', public.submit_application(jsonb_build_object(
  'invite_code', (select id from public.zz_check_ids where name = 'code8'),
  'spot_id', 2, -- 送ってもスポットはコードのものになる
  'shop_name', '確認の茶房',
  'contact_name', '確認 担当',
  'contact_email', 'tantou@example.com',
  'contact_phone', '076-000-0000'
))::text;

insert into public.zz_check_results (name, ok, detail)
select '申請：正しいコードで申請でき、スポットはコードのもの', a.spot_id = 8 and a.invite_id is not null,
  a.spot_id::text
from public.shop_applications a where a.id = (select id::uuid from public.zz_check_ids where name = 'app');

-- ============================================================
-- ほかの利用者は、使われたコードを使えない
-- ============================================================

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f3';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select '他人：使われたコードは通らない', count(*) = 0, count(*)::text
from public.check_shop_invite((select id from public.zz_check_ids where name = 'code8'));

insert into public.zz_check_results (name, ok, detail)
select '他人：使われたコードでは申請できない', r is null, coalesce(r::text, 'null')
from (select public.submit_application(jsonb_build_object(
  'invite_code', (select id from public.zz_check_ids where name = 'code8'),
  'shop_name', 'x', 'contact_name', 'x', 'contact_email', 'x@example.com', 'contact_phone', '0')) as r) x;

-- ============================================================
-- 管理者：使用済みの確認、却下、取り消し、期限切れ
-- ============================================================

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d3';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select '使ったコードに使った人と日時が入る', used_by = '00000000-0000-0000-0000-0000000000e3' and used_at is not null,
  coalesce(used_by::text, 'null')
from public.shop_invites
where spot_id = 8 and revoked_at is null;

select public.review_application((select id::uuid from public.zz_check_ids where name = 'app'), false, '住所を確かめられませんでした');

select public.admin_set_status('invite',
  (select id::text from public.shop_invites where spot_id = 2 and revoked_at is null and used_by is null), 'revoked', null);

insert into public.zz_check_results (name, ok, detail)
select '取り消し：使用済みのコードは取り消せない', r like '%NOT_FOUND%', r
from public.zz_check_try($q$select public.admin_set_status('invite', (select id::text from public.shop_invites where spot_id = 8 and used_by is not null), 'revoked', null)$q$) r;

reset role;
update public.shop_invites set expires_at = now() - interval '1 minute' where spot_id = 3;

-- ============================================================
-- お店役：申請し直し（コードを聞かない）
-- ============================================================

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
set local role authenticated;

insert into public.zz_check_ids
select 'app2', public.submit_application(jsonb_build_object(
  'shop_name', '確認の茶房（直した）',
  'contact_name', '確認 担当',
  'contact_email', 'tantou@example.com',
  'contact_phone', '076-000-0000'
))::text;

insert into public.zz_check_results (name, ok, detail)
select '申請し直し：コードなしで、前と同じコードとスポットで申請できる',
  a2.spot_id = 8 and a2.invite_id = a1.invite_id and a2.status = 'pending', a2.shop_name
from public.shop_applications a1, public.shop_applications a2
where a1.id = (select id::uuid from public.zz_check_ids where name = 'app')
  and a2.id = (select id::uuid from public.zz_check_ids where name = 'app2');

insert into public.zz_check_results (name, ok, detail)
select '取り消したコードは通らない', count(*) = 0, count(*)::text
from public.check_shop_invite((select id from public.zz_check_ids where name = 'code2'));

insert into public.zz_check_results (name, ok, detail)
select '期限切れのコードは通らない', count(*) = 0, count(*)::text
from public.check_shop_invite((select id from public.zz_check_ids where name = 'code3'));

-- ============================================================
-- 承認すると、そのスポットにはもう発行できない
-- ============================================================

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d3';
set local role authenticated;

select public.review_application((select id::uuid from public.zz_check_ids where name = 'app2'), true, null);

insert into public.zz_check_results (name, ok, detail)
select '承認：お店になる', role = 'official', role
from public.profiles where id = '00000000-0000-0000-0000-0000000000e3';

insert into public.zz_check_results (name, ok, detail)
select '発行：お店のあるスポットには発行できない', r like '%LIMIT_REACHED%', r
from public.zz_check_try('select * from public.issue_shop_invite(8)') r;

insert into public.zz_check_results (name, ok, detail)
select 'admin_actions：発行と取り消しが記録される',
  count(*) filter (where action = 'issue_invite') = 4 and count(*) filter (where action = 'revoke_invite') = 1,
  string_agg(action, ',' order by id)
from public.admin_actions where admin_id = '00000000-0000-0000-0000-0000000000d3';

-- ============================================================
-- 続けて間違えた人を止める（1時間に10回）
-- ============================================================

reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select '10回までは確かめられる', count(*) = 0, count(*)::text
from generate_series(1, 10) g, lateral public.check_shop_invite('WRONG' || g) x;

insert into public.zz_check_results (name, ok, detail)
select '11回目は TOO_MANY_ATTEMPTS', r like '%TOO_MANY_ATTEMPTS%', r
from public.zz_check_try($q$select * from public.check_shop_invite('WRONG11')$q$) r;

insert into public.zz_check_results (name, ok, detail)
select '止められている間は、申請からも確かめられない', r like '%TOO_MANY_ATTEMPTS%', r
from public.zz_check_try($q$select public.submit_application('{"invite_code": "WRONG12", "shop_name": "x", "contact_name": "x", "contact_email": "x@example.com", "contact_phone": "0"}')$q$) r;

reset role;
update public.shop_invite_failures set failed_at = now() - interval '61 minutes'
 where user_id = '00000000-0000-0000-0000-0000000000a3';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
set local role authenticated;

insert into public.zz_check_results (name, ok, detail)
select '1時間たつと、また確かめられる', r = 'ok', r
from public.zz_check_try($q$select * from public.check_shop_invite('WRONG13')$q$) r;

-- ============================================================
-- 未ログイン（anon）
-- ============================================================

reset role;
set local request.jwt.claim.sub = '';
set local role anon;

insert into public.zz_check_results (name, ok, detail)
select 'anon：確かめる・発行は呼べない', r1 <> 'ok' and r2 <> 'ok', r1 || ' / ' || r2
from public.zz_check_try($q$select * from public.check_shop_invite('ABCDEFGH')$q$) r1,
     public.zz_check_try('select * from public.issue_shop_invite(2)') r2;

insert into public.zz_check_results (name, ok, detail)
select 'anon：申請コードの表は読めない', r <> 'ok', r
from public.zz_check_try('select * from public.shop_invites') r;

reset role;

select no, ok, name, detail from public.zz_check_results order by no;
select bool_and(ok) as all_ok from public.zz_check_results;

rollback;
