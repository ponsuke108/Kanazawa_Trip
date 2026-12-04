// （v11 第3段階）管理者の操作（要件定義書 10.3、BR-26、BR-29）。
// 画面でも出し分けるが、守るのはデータベースの RLS と RPC（管理者でなければ FORBIDDEN）。
// どの操作も RPC が admin_actions に記録する
import { USE_MOCK } from '@/api/config';
import { ApiError } from '@/api/errors';
import {
  sortApplications,
  toApplication,
  toSpotPost,
  type ApplicationRow,
  type SpotPostRow,
} from '@/api/mappers';
import { mockApi } from '@/api/mock/mockApi';
import { APPLICATION_COLUMNS, SHOP_COLUMNS, toShopDetail } from '@/api/shops';
import { POST_COLUMNS } from '@/api/spotPosts';
import { call, isUuid, maybeOne, one, rows, spotImageUrlOf } from '@/api/supabaseCall';
import { getSupabase } from '@/lib/supabase';
import type {
  ShopApplication,
  ShopDetail,
  ShopInvite,
  ShopInviteStatus,
  SpotPost,
} from '@/types/models';

const PAGE_SIZE = 20;

// 申請の一覧：審査中を古い順、その下に審査済みを新しい順（6.6 S-21）
export async function getApplications(): Promise<ShopApplication[]> {
  if (USE_MOCK) return mockApi.getApplications();
  const data = await rows(
    getSupabase()
      .from('shop_applications')
      .select(APPLICATION_COLUMNS)
      .order('created_at', { ascending: false }),
  );
  return sortApplications((data as unknown as ApplicationRow[]).map(toApplication));
}

export async function getApplication(id: string): Promise<ShopApplication | null> {
  if (USE_MOCK) return mockApi.getApplication(id);
  if (!isUuid(id)) return null;
  const row = await maybeOne(
    getSupabase().from('shop_applications').select(APPLICATION_COLUMNS).eq('id', id).maybeSingle(),
  );
  return row ? toApplication(row as unknown as ApplicationRow) : null;
}

// RPC review_application（BR-26）。却下は理由が必須
export async function reviewApplication(input: {
  id: string;
  approve: boolean;
  reason?: string;
}): Promise<void> {
  if (USE_MOCK) return mockApi.reviewApplication(input);
  await call(
    getSupabase().rpc('review_application', {
      p_id: input.id,
      p_approve: input.approve,
      p_reason: input.reason?.trim() || null,
    }),
  );
}

// お店の一覧（S-21）。特典の数はお店の本人だけが読めるので、ここでは 0
export async function getShops(): Promise<ShopDetail[]> {
  if (USE_MOCK) return mockApi.getShops();
  const data = await rows(
    getSupabase().from('shops').select(SHOP_COLUMNS).order('created_at', { ascending: false }),
  );
  return (data as unknown as Parameters<typeof toShopDetail>[0][]).map((r) =>
    toShopDetail(r, { rewardCount: 0, usedRewardCount: 0 }),
  );
}

// ---- （v28、K78）申請コード（BR-26） ----

type ShopInviteRow = {
  id: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  spot: { id: number; name: string } | null;
  used: { display_name: string } | null;
};

function inviteStatusOf(r: ShopInviteRow, now: number): ShopInviteStatus {
  if (r.revoked_at) return 'revoked';
  if (r.used_at) return 'used';
  if (Date.parse(r.expires_at) <= now) return 'expired';
  return 'unused';
}

// 発行した申請コードの一覧を新しい順に。コードそのものはデータベースにも残らない（ハッシュだけ）
export async function getShopInvites(): Promise<ShopInvite[]> {
  if (USE_MOCK) return mockApi.getShopInvites();
  const data = await rows(
    getSupabase()
      .from('shop_invites')
      .select(
        'id, created_at, expires_at, used_at, revoked_at, spot:spots(id, name), used:profiles!shop_invites_used_by_fkey(display_name)',
      )
      .order('created_at', { ascending: false }),
  );
  const now = Date.now();
  return (data as unknown as ShopInviteRow[]).map((r) => ({
    id: r.id,
    spot: { id: r.spot?.id ?? 0, name: r.spot?.name ?? '' },
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    status: inviteStatusOf(r, now),
    usedByName: r.used?.display_name ?? null,
  }));
}

// RPC issue_shop_invite：コードを発行する。コードが見えるのはこのときだけ。
// そのスポットの前の未使用のコードは取り消される。お店があるスポットは LIMIT_REACHED
export async function issueShopInvite(
  spotId: number,
): Promise<{ code: string; expiresAt: string }> {
  if (USE_MOCK) return mockApi.issueShopInvite(spotId);
  const data = await one(getSupabase().rpc('issue_shop_invite', { p_spot_id: spotId }));
  const first = data[0];
  if (!first) throw new ApiError('UNKNOWN', '結果が空です');
  return { code: first.code, expiresAt: first.expires_at };
}

// 未使用のコードを取り消す
export async function revokeShopInvite(id: string): Promise<void> {
  if (USE_MOCK) return mockApi.revokeShopInvite(id);
  await setStatus('invite', id, 'revoked');
}

async function setStatus(target: string, id: string, value: string, reason?: string) {
  await call(
    getSupabase().rpc('admin_set_status', {
      p_target: target,
      p_id: id,
      p_value: value,
      p_reason: reason?.trim() || null,
    }),
  );
}

// お店の停止・再開（BR-29）。お店を止めると、キャンペーンも止まる
export async function setShopStatus(
  shopId: string,
  status: 'active' | 'suspended',
  reason?: string,
): Promise<void> {
  if (USE_MOCK) return mockApi.setShopStatus(shopId, status, reason);
  await setStatus('shop', shopId, status, reason);
}

// キャンペーンの停止・再開（BR-27、BR-29）
export async function setCampaignStatus(
  campaignId: string,
  status: 'active' | 'stopped',
  reason?: string,
): Promise<void> {
  if (USE_MOCK) return mockApi.setCampaignStatus(campaignId, status, reason);
  await setStatus('campaign', campaignId, status, reason);
}

// すべての投稿（非表示を含む）を新しい順に20件ずつ（S-21）
export async function getAllSpotPosts({
  page,
}: {
  page: number;
}): Promise<{ items: SpotPost[]; hasMore: boolean }> {
  if (USE_MOCK) return mockApi.getAllSpotPosts({ page });
  const from = page * PAGE_SIZE;
  const data = await rows(
    getSupabase()
      .from('spot_posts')
      .select(POST_COLUMNS)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + PAGE_SIZE),
  );
  const posts = (data as unknown as SpotPostRow[]).map((r) => toSpotPost(r, spotImageUrlOf));
  return { items: posts.slice(0, PAGE_SIZE), hasMore: posts.length > PAGE_SIZE };
}

// 投稿の非表示・再表示（BR-29）
export async function setSpotPostHidden(
  postId: string,
  hidden: boolean,
  reason?: string,
): Promise<void> {
  if (USE_MOCK) return mockApi.setSpotPostHidden(postId, hidden, reason);
  await setStatus('post', postId, hidden ? 'hidden' : 'shown', reason);
}

// スポットの使用中止（BR-29）。再開はできない
export async function setSpotActive(
  spotId: number,
  active: boolean,
  reason?: string,
): Promise<void> {
  if (USE_MOCK) return mockApi.setSpotActive(spotId, active, reason);
  await setStatus('spot', String(spotId), active ? 'active' : 'inactive', reason);
}
