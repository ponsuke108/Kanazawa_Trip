-- （v28、K78）I-49 お店の申請コード
-- 要件定義書 BR-26、9.2（shop_invites、shop_invite_failures、shop_applications.invite_id）、9.4、10.9。
-- 申請には、管理者が発行する申請コードが要る。元のコードは保存せず、SHA-256 のハッシュだけを持つ。
-- 2回実行してもエラーにならないように書く

-- ============================================================
-- テーブル（9.2）
-- ============================================================

create table if not exists public.shop_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  spot_id int not null references public.spots (id),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);
-- 同じスポットの、使われていない・取り消されていないコードは1つ
create unique index if not exists shop_invites_one_open
  on public.shop_invites (spot_id) where used_by is null and revoked_at is null;
create index if not exists shop_invites_used_by_idx on public.shop_invites (used_by);

-- 申請コードの入力の失敗（続けて間違えた人を止める）。入力したコードは保存しない
create table if not exists public.shop_invite_failures (
  user_id uuid not null references public.profiles (id) on delete cascade,
  failed_at timestamptz not null default now()
);
create index if not exists shop_invite_failures_user_idx
  on public.shop_invite_failures (user_id, failed_at);

-- 使った申請コード（申請し直しも同じもの）。v28 より前の申請は空のまま残す
alter table public.shop_applications
  add column if not exists invite_id uuid references public.shop_invites (id);

-- 管理者の記録に、申請コードの発行と取り消しを足す
alter table public.admin_actions drop constraint if exists admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check check (action in (
  'approve_application', 'reject_application', 'suspend_shop', 'resume_shop',
  'stop_campaign', 'resume_campaign', 'hide_post', 'show_post', 'deactivate_spot',
  'issue_invite', 'revoke_invite'
));

-- ============================================================
-- RLS（9.4）。shop_invites は管理者だけが読める。作る・変えるのは RPC だけ。
-- shop_invite_failures は誰も直接は読めない
-- ============================================================

alter table public.shop_invites enable row level security;
alter table public.shop_invite_failures enable row level security;
revoke all on public.shop_invites, public.shop_invite_failures from anon, authenticated;
grant select on public.shop_invites to authenticated;

drop policy if exists shop_invites_select_admin on public.shop_invites;
create policy shop_invites_select_admin on public.shop_invites
  for select to authenticated using ((select public.is_admin()));

-- ============================================================
-- 申請コードの部品
-- ============================================================

-- 入力のゆれをそろえる：大文字にして、空白とハイフンを除く（BR-26）
create or replace function public.shop_invite_normalize(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[\s\-]', '', 'g'));
$$;

create or replace function public.shop_invite_hash(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(public.shop_invite_normalize(p_code), 'UTF8')), 'hex');
$$;

-- 8文字のコードを作る。見間違えやすい 0 O 1 I L を除いた英数字から、推測できない乱数で選ぶ。
-- 乱数は gen_random_uuid()（暗号の強さの乱数）の、版と種類の情報を含まないバイトを使い、
-- 文字の数で割り切れない分は捨てて、どの文字も同じ確からしさで出るようにする
create or replace function public.shop_invite_new_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_n constant int := length(v_chars);
  v_limit constant int := 256 - (256 % length(v_chars));
  v_code text := '';
  v_bytes bytea;
  v_b int;
  v_i int;
begin
  while length(v_code) < 8 loop
    v_bytes := uuid_send(gen_random_uuid());
    foreach v_i in array array[0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14, 15] loop
      v_b := get_byte(v_bytes, v_i);
      if v_b < v_limit and length(v_code) < 8 then
        v_code := v_code || substr(v_chars, (v_b % v_n) + 1, 1);
      end if;
    end loop;
  end loop;
  return v_code;
end;
$$;

-- 直近1時間の失敗が10回以上なら TOO_MANY_ATTEMPTS（BR-26）
create or replace function public.shop_invite_guard(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shop_invite_failures f where f.failed_at < now() - interval '1 day';
  if (
    select count(*) from public.shop_invite_failures f
    where f.user_id = p_uid and f.failed_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_ATTEMPTS';
  end if;
end;
$$;

-- 有効なコードを探す。違う・期限切れ・使用済み・取り消し済みなら null（どれなのかは返さない）
create or replace function public.shop_invite_find(p_code text)
returns public.shop_invites
language sql
stable
security definer
set search_path = ''
as $$
  select i.* from public.shop_invites i
  where i.code_hash = public.shop_invite_hash(p_code)
    and i.used_by is null
    and i.revoked_at is null
    and i.expires_at > now();
$$;

revoke execute on function public.shop_invite_normalize(text) from public, anon, authenticated;
revoke execute on function public.shop_invite_hash(text) from public, anon, authenticated;
revoke execute on function public.shop_invite_new_code() from public, anon, authenticated;
revoke execute on function public.shop_invite_guard(uuid) from public, anon, authenticated;
revoke execute on function public.shop_invite_find(text) from public, anon, authenticated;

-- ============================================================
-- RPC check_shop_invite（10.9、BR-26）。一般の利用者だけ。使ったことにはしない。
-- 正しければ (spot_id, spot_name) を1行返す。違えば失敗を記録して0行を返す
-- （例外にすると失敗の記録も取り消されるため。api が0行を INVITE_INVALID にする）
-- ============================================================

create or replace function public.check_shop_invite(p_code text)
returns table (spot_id int, spot_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.shop_invites;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHORIZED';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.role = 'user') then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  perform public.shop_invite_guard(v_uid);
  v_invite := public.shop_invite_find(p_code);
  if v_invite.id is null then
    insert into public.shop_invite_failures (user_id) values (v_uid);
    return;
  end if;
  return query select s.id, s.name from public.spots s where s.id = v_invite.spot_id;
end;
$$;
revoke execute on function public.check_shop_invite(text) from public, anon;
grant execute on function public.check_shop_invite(text) to authenticated;

-- ============================================================
-- RPC issue_shop_invite（10.9、BR-26）。管理者のみ。
-- 使用中のスポットで、お店がまだないときだけ。同じスポットの未使用のコードは取り消してから作り、
-- ハッシュだけを保存して、元のコードを1度だけ返す。期限は発行から30日
-- ============================================================

create or replace function public.issue_shop_invite(p_spot_id int)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_id uuid;
  v_expires timestamptz := now() + interval '30 days';
  v_try int := 0;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHORIZED';
  end if;
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if not exists (select 1 from public.spots s where s.id = p_spot_id and s.is_active) then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if exists (select 1 from public.shops s where s.spot_id = p_spot_id) then
    raise exception using errcode = 'P0001', message = 'LIMIT_REACHED';
  end if;

  update public.shop_invites i set revoked_at = now()
   where i.spot_id = p_spot_id and i.used_by is null and i.revoked_at is null;

  loop
    v_try := v_try + 1;
    v_code := public.shop_invite_new_code();
    begin
      insert into public.shop_invites (code_hash, spot_id, created_by, expires_at)
      values (public.shop_invite_hash(v_code), p_spot_id, v_uid, v_expires)
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- まれにハッシュが前のコードと重なったら作り直す
      if v_try >= 5 then
        raise;
      end if;
    end;
  end loop;

  insert into public.admin_actions (admin_id, action, target_id, reason)
  values (v_uid, 'issue_invite', v_id::text, null);
  return query select v_code, v_expires;
end;
$$;
revoke execute on function public.issue_shop_invite(int) from public, anon;
grant execute on function public.issue_shop_invite(int) to authenticated;

-- ============================================================
-- RPC submit_application（10.9、BR-26）を申請コードつきにする。
-- 初めての申請は p_input.invite_code を確かめ、スポットはコードのものを使い、コードに used_by と used_at を入れる。
-- 却下のあとの申請し直しは、その人が前に使ったコードをそのまま使う（コードは聞かない）。
-- コードが違うときは、失敗を記録して null を返す（api が INVITE_INVALID にする）
-- ============================================================

create or replace function public.submit_application(p_input jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.shop_invites;
  v_spot_id int;
  v_draft jsonb := p_input -> 'campaign_draft';
  v_id uuid;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHORIZED';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.role = 'user') then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if exists (
    select 1 from public.shop_applications a where a.user_id = v_uid and a.status = 'pending'
  ) then
    raise exception using errcode = 'P0001', message = 'LIMIT_REACHED';
  end if;

  -- 前に使ったコードがあれば、申請し直し（BR-26）
  select i.* into v_invite from public.shop_invites i
   where i.used_by = v_uid
   order by i.used_at desc
   limit 1;
  if v_invite.id is null then
    perform public.shop_invite_guard(v_uid);
    v_invite := public.shop_invite_find(p_input ->> 'invite_code');
    if v_invite.id is null then
      insert into public.shop_invite_failures (user_id) values (v_uid);
      return null;
    end if;
    -- 同じコードで同時に申請されても、使えるのは1人だけ
    perform 1 from public.shop_invites i where i.id = v_invite.id and i.used_by is null for update;
    if not found then
      return null;
    end if;
  end if;
  v_spot_id := v_invite.spot_id;

  if not exists (select 1 from public.spots s where s.id = v_spot_id and s.is_active) then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  -- 1つのスポットに、お店は1つだけ
  if exists (select 1 from public.shops s where s.spot_id = v_spot_id) then
    raise exception using errcode = 'P0001', message = 'LIMIT_REACHED';
  end if;
  if jsonb_typeof(v_draft) = 'null' then
    v_draft := null;
  end if;
  if not public.valid_campaign_draft(v_draft) then
    raise exception using errcode = 'P0001', message = 'CAMPAIGN_INVALID';
  end if;

  begin
    insert into public.shop_applications (
      user_id, spot_id, invite_id, shop_name, introduction, contact_name, contact_email, contact_phone,
      campaign_draft
    ) values (
      v_uid,
      v_spot_id,
      v_invite.id,
      btrim(coalesce(p_input ->> 'shop_name', '')),
      btrim(coalesce(p_input ->> 'introduction', '')),
      btrim(coalesce(p_input ->> 'contact_name', '')),
      btrim(coalesce(p_input ->> 'contact_email', '')),
      btrim(coalesce(p_input ->> 'contact_phone', '')),
      v_draft
    )
    returning id into v_id;
  exception when check_violation or not_null_violation then
    raise exception using errcode = 'P0001', message = 'APPLICATION_INVALID';
  end;

  update public.shop_invites i set used_by = v_uid, used_at = now()
   where i.id = v_invite.id and i.used_by is null;
  return v_id;
end;
$$;
revoke execute on function public.submit_application(jsonb) from public, anon;
grant execute on function public.submit_application(jsonb) to authenticated;

-- ============================================================
-- RPC admin_set_status（10.9、BR-29）に、申請コードの取り消し（'invite'、'revoked'）を足す。
-- 未使用のものだけ取り消せる
-- ============================================================

create or replace function public.admin_set_status(p_target text, p_id text, p_value text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_action text;
  v_count int;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHORIZED';
  end if;
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v_reason is not null and char_length(v_reason) > 200 then
    raise exception using errcode = 'P0001', message = 'REASON_INVALID';
  end if;

  begin
    if p_target = 'shop' and p_value in ('active', 'suspended') then
      v_action := case p_value when 'suspended' then 'suspend_shop' else 'resume_shop' end;
      update public.shops s set status = p_value where s.id = p_id::uuid;
    elsif p_target = 'campaign' and p_value in ('active', 'stopped') then
      v_action := case p_value when 'stopped' then 'stop_campaign' else 'resume_campaign' end;
      update public.campaigns c set status = p_value where c.id = p_id::uuid;
    elsif p_target = 'post' and p_value in ('hidden', 'shown') then
      v_action := case p_value when 'hidden' then 'hide_post' else 'show_post' end;
      update public.spot_posts p set is_hidden = (p_value = 'hidden') where p.id = p_id::uuid;
    elsif p_target = 'spot' and p_value = 'inactive' then
      v_action := 'deactivate_spot';
      update public.spots s set is_active = false where s.id = p_id::int;
    elsif p_target = 'invite' and p_value = 'revoked' then
      v_action := 'revoke_invite';
      update public.shop_invites i set revoked_at = now()
       where i.id = p_id::uuid and i.used_by is null and i.revoked_at is null;
    else
      raise exception using errcode = 'P0001', message = 'FORBIDDEN';
    end if;
    get diagnostics v_count = row_count;
  exception
    when invalid_text_representation then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    -- 再開するキャンペーンのほかに、すでに active のキャンペーンがある（1つのお店に1つ。BR-27）
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'LIMIT_REACHED';
  end;
  if v_count = 0 then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;

  insert into public.admin_actions (admin_id, action, target_id, reason)
  values (v_uid, v_action, p_id, v_reason);
end;
$$;
revoke execute on function public.admin_set_status(text, text, text, text) from public, anon;
grant execute on function public.admin_set_status(text, text, text, text) to authenticated;
