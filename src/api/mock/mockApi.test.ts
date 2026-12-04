import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi, resetMockState } from '@/api/mock/mockApi';

// 要件定義書 9.7「このデータで確認できること」
describe('モックの並び順（9.7）', () => {
  beforeEach(() => {
    resetMockState();
    mockApi.signInAsTaro();
  });

  it('定番以外を含む（BR-02）：plan-1 と plan-4 は true、plan-2 は false（金沢駅は起点）', async () => {
    const all = await mockApi.searchPlans({ tagIds: [], page: 0 });
    const byId = Object.fromEntries(all.items.map((p) => [p.id, p.hasMinorSpot]));
    expect(byId).toEqual({ 'mock-plan-1': true, 'mock-plan-2': false, 'mock-plan-4': true });
  });

  it('検索（BR-01）：「写真」では、一致数が同じなら定番以外を含む plan-1 が plan-2 より先', async () => {
    const result = await mockApi.searchPlans({ tagIds: [4], page: 0 });
    expect(result.items.map((p) => p.id)).toEqual(['mock-plan-1', 'mock-plan-2']);
    expect(result.totalCount).toBe(2);
    expect(result.hasMore).toBe(false);
  });

  it('検索（BR-01）：一致したタグ数が多い順', async () => {
    // 歴史(3)・時短(6)：plan-4 は2つ一致、plan-1 は1つ一致
    const result = await mockApi.searchPlans({ tagIds: [3, 6], page: 0 });
    expect(result.items.map((p) => p.id)).toEqual(['mock-plan-4', 'mock-plan-1']);
  });

  it('検索（BR-01）：タグなしは公開中のプランをすべて出し、下書きは出さない', async () => {
    const result = await mockApi.searchPlans({ tagIds: [], page: 0 });
    expect(result.items.map((p) => p.id)).toEqual(['mock-plan-1', 'mock-plan-4', 'mock-plan-2']);
  });

  it('ランキング（BR-11）：総合は plan-2、plan-1、plan-4 の順', async () => {
    const items = await mockApi.getRanking({ choice: { type: 'overall' }, limit: 20 });
    expect(items.map((p) => p.id)).toEqual(['mock-plan-2', 'mock-plan-1', 'mock-plan-4']);
    expect(items.map((p) => p.likeCount)).toEqual([8, 5, 2]);
  });

  it('ランキング（BR-11）：定番以外は plan-1、plan-4 の順', async () => {
    const items = await mockApi.getRanking({ choice: { type: 'minor' }, limit: 20 });
    expect(items.map((p) => p.id)).toEqual(['mock-plan-1', 'mock-plan-4']);
  });

  it('ランキング（v25、K76）：タグはそのタグが付いたプランだけを、いいね数の順に出す', async () => {
    const items = await mockApi.getRanking({ choice: { type: 'tag', tagId: 3 }, limit: 20 });
    expect(items.map((p) => p.id)).toEqual(['mock-plan-1', 'mock-plan-4']);
    const none = await mockApi.getRanking({ choice: { type: 'tag', tagId: 7 }, limit: 20 });
    expect(none).toEqual([]);
  });

  it('ランキング（v25、K76）：秋は、秋に付いたいいねのあるプランだけを出す', async () => {
    // テスト太郎は10月に plan-1 と plan-4 にいいねしている
    const autumn = await mockApi.getRanking({
      choice: { type: 'season', season: 'autumn' },
      limit: 20,
    });
    const ids = autumn.map((p) => p.id);
    expect(ids).toContain('mock-plan-1');
    expect(ids).toContain('mock-plan-4');
    expect(ids).not.toContain('mock-plan-3'); // 下書き
  });

  it('ランキング（v25）：件数は limit まで', async () => {
    const items = await mockApi.getRanking({ choice: { type: 'overall' }, limit: 2 });
    expect(items).toHaveLength(2);
  });

  it('下書きは本人のマイページにだけ出る', async () => {
    const mine = await mockApi.getMyPlans();
    expect(mine.map((p) => p.id)).toEqual(['mock-plan-3', 'mock-plan-2']);
  });

  it('いいねしたプランは plan-4、plan-1 の順（いいねした日時の新しい順）', async () => {
    const liked = await mockApi.getLikedPlans();
    expect(liked.map((p) => p.id)).toEqual(['mock-plan-4', 'mock-plan-1']);
  });

  it('コピー元の表示（BR-07）：plan-4 のコピー元はテスト太郎', async () => {
    const plan = await mockApi.getPlan('mock-plan-4');
    expect(plan?.sourcePlan).toEqual({ id: 'mock-plan-2', authorName: 'テスト太郎' });
  });

  it('自分のプランにはいいねできない（BR-08）', async () => {
    await expect(mockApi.likePlan('mock-plan-2')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('ログインしていなければ、作る・変える操作は UNAUTHORIZED（BR-14）', async () => {
    await mockApi.signOut();
    await expect(mockApi.likePlan('mock-plan-1')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(mockApi.hasLiked('mock-plan-1')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(mockApi.getLists()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('（v28、K79）ゲストは見る・探す機能を使え、下書きは読めない', async () => {
    await mockApi.signOut();
    expect((await mockApi.getTags()).length).toBeGreaterThan(0);
    expect((await mockApi.getSpots()).length).toBeGreaterThan(0);
    const all = await mockApi.searchPlans({ tagIds: [], page: 0 });
    expect(all.items.length).toBeGreaterThan(0);
    expect(all.items.every((p) => p.status === 'published')).toBe(true);
    expect(await mockApi.getPlan('mock-plan-1')).not.toBeNull();
    expect(await mockApi.getPlan('mock-plan-3')).toBeNull();
    expect(
      (await mockApi.getRanking({ choice: { type: 'overall' }, limit: 20 })).length,
    ).toBeGreaterThan(0);
  });
});

describe('モックの保存（BR-06）', () => {
  beforeEach(() => {
    resetMockState();
    mockApi.signInAsTaro();
  });

  it('スポット1つでは公開できず、VALIDATION になる', async () => {
    await expect(
      mockApi.savePlan({
        id: null,
        title: 'テスト',
        status: 'published',
        sourcePlanId: null,
        tagIds: [1],
        blocks: [{ type: 'spot', spotId: 1, transportMode: null, imagePath: null }],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', issues: [{ code: 'SPOTS_TOO_FEW' }] });
  });

  it('下書きならスポット1つでも保存でき、本人のマイページに出る', async () => {
    const { id } = await mockApi.savePlan({
      id: null,
      title: '',
      status: 'draft',
      sourcePlanId: null,
      tagIds: [],
      blocks: [{ type: 'spot', spotId: 1, transportMode: null, imagePath: null }],
    });
    const mine = await mockApi.getMyPlans();
    expect(mine[0].id).toBe(id);
  });
});

// （v11）9.7 のモックの追加データと 11.6 のテスト
describe('（v11）モックのスポットの登録（BR-20）', () => {
  beforeEach(() => {
    resetMockState();
    mockApi.signInAsTaro();
  });

  it('同じ osm_ref で既存の id が返る', async () => {
    const [terminal] = await mockApi.searchPlaces('クルーズ');
    expect(terminal?.existingSpotId).toBe(100001);
    if (!terminal) throw new Error('候補がない');
    await expect(mockApi.registerSpot(terminal)).resolves.toEqual({ spotId: 100001, reused: true });
  });

  it('金沢市の外で OUT_OF_AREA になる', async () => {
    const [outside] = await mockApi.searchPlaces('白山比咩');
    if (!outside) throw new Error('候補がない');
    await expect(mockApi.registerSpot(outside)).rejects.toMatchObject({ code: 'OUT_OF_AREA' });
  });

  it('50m 以内の同じ名前なら既存のスポット（にし茶屋街、id 8）を使う', async () => {
    const [nishi] = await mockApi.searchPlaces('にし茶屋');
    expect(nishi?.existingSpotId).toBeNull();
    if (!nishi) throw new Error('候補がない');
    await expect(mockApi.registerSpot(nishi)).resolves.toEqual({ spotId: 8, reused: true });
  });

  it('新しい場所は 100003 から登録され、getSpots に出る（エリアが空なので最後）', async () => {
    const result = await mockApi.registerSpot({
      osmRef: 'node/123',
      name: '確認の甘味処',
      lat: 36.57,
      lng: 136.66,
      address: '石川県金沢市確認町',
      placeKind: '飲食店',
      existingSpotId: null,
    });
    expect(result).toEqual({ spotId: 100003, reused: false });
    const spots = await mockApi.getSpots();
    expect(spots.at(-1)).toMatchObject({
      id: 100003,
      source: 'user',
      area: null,
      spotType: 'minor',
    });
    // もう一度登録すると同じ id
    const again = await mockApi.searchPlaces('クルーズ');
    expect(again).toHaveLength(1);
  });

  it('デモ用のスポットと利用者のスポットが getSpots に入る（9.7）', async () => {
    const ids = (await mockApi.getSpots()).map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining([90001, 100001, 100002]));
  });
});

describe('（v11）モックのリスト・投稿・共有', () => {
  beforeEach(() => {
    resetMockState();
    mockApi.signInAsTaro();
  });

  it('テスト太郎のリストは2つ。同じスポットは2回入らない（BR-18）', async () => {
    const lists = await mockApi.getLists();
    expect(lists.map((l) => l.name)).toEqual(['冬の金沢 1日目', '雨の日']);
    expect(lists[0]?.firstSpotNames).toEqual(['金沢駅', '近江町市場', '鈴木大拙館']);
    await expect(mockApi.addSpotToList('mock-list-2', 13)).resolves.toEqual({ added: false });
    await expect(mockApi.addSpotToList('mock-list-2', 5)).resolves.toEqual({ added: true });
    const detail = await mockApi.getList('mock-list-2');
    expect(detail?.spots.map((s) => s.id)).toEqual([13, 12, 5]);
  });

  it('リストは1人20個まで（LIMIT_REACHED）', async () => {
    for (let i = 0; i < 18; i += 1) await mockApi.createList({ name: `リスト${i}` });
    await expect(mockApi.createList({ name: '21個目' })).rejects.toMatchObject({
      code: 'LIMIT_REACHED',
    });
  });

  it('投稿の数がスポットに入り、キャンペーン中のお店がわかる', async () => {
    const spots = await mockApi.getSpots();
    expect(spots.find((s) => s.id === 8)?.postCount).toBe(1);
    expect(spots.find((s) => s.id === 100001)?.postCount).toBe(1);
    const posts = await mockApi.getSpotPosts({ spotId: 8, page: 0 });
    expect(posts.items.map((p) => p.author.displayName)).toEqual(['テスト花子']);
    expect(await mockApi.getMySpotPosts()).toHaveLength(1);
  });

  it('共有リンクで、ログインしていなくてもプランが見られる（BR-30）', async () => {
    const { url } = await mockApi.createShareLink('mock-plan-2');
    const token = url.split('/shared/')[1] ?? '';
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    await mockApi.signOut();
    const plan = await mockApi.getSharedPlan(token);
    expect(plan?.id).toBe('mock-plan-2');
    expect(plan?.author.id).toBe('');
    mockApi.signInAsTaro();
    await mockApi.stopShareLink('mock-plan-2');
    expect(await mockApi.getSharedPlan(token)).toBeNull();
  });
});

// （v11 第3段階）利用者の種類・お店・キャンペーン・特典（9.7、BR-25〜BR-29）
describe('モックのお店とキャンペーン（9.7）', () => {
  const shop = { lat: 36.557, lng: 136.648 }; // テスト茶房（スポット 100002）

  beforeEach(() => {
    // モックのキャンペーンは 2026-11-01〜2026-12-31。日付を期間の中に固定する
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T12:00:00+09:00'));
    resetMockState();
    mockApi.signInAsTaro();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('テスト茶房はキャンペーン中（地図の札・S-05）', async () => {
    const spot = await mockApi.getSpot(100002);
    expect(spot?.hasActiveCampaign).toBe(true);
    expect(spot?.campaign?.title).toBe('投稿で抹茶ラテ割引');
    expect(spot?.shopName).toBe('テスト茶房');
  });

  it('お店から100m以内で投稿すると特典が出て、2回目は出ない（BR-28）', async () => {
    const near = { ...shop, accuracy: 20 };
    const check = await mockApi.checkCampaignEligibility({ spotId: 100002, ...near });
    expect(check.eligible).toBe(true);
    const { path } = await mockApi.uploadSpotPostImage(
      new File(['x'], 'a.jpg', { type: 'image/jpeg' }),
    );
    const first = await mockApi.saveSpotPost({
      id: null,
      spotId: 100002,
      body: 'おいしかった',
      imagePaths: [path],
      position: near,
    });
    expect(first.rewardId).not.toBeNull();
    const mine = await mockApi.getMySpotPosts();
    expect(mine[0]?.isCampaign).toBe(true);
    expect(mine[0]?.rewardId).toBe(first.rewardId);
    const second = await mockApi.saveSpotPost({
      id: null,
      spotId: 100002,
      body: 'また来た',
      imagePaths: [path],
      position: near,
    });
    expect(second.rewardId).toBeNull();
    await mockApi.useReward(first.rewardId ?? '');
    await expect(mockApi.useReward(first.rewardId ?? '')).rejects.toMatchObject({
      code: 'CAMPAIGN_NOT_ELIGIBLE',
    });
  });

  it('遠いとき・誤差が大きいときは対象でない（BR-28）', async () => {
    const far = await mockApi.checkCampaignEligibility({
      spotId: 100002,
      lat: shop.lat + 0.002,
      lng: shop.lng,
      accuracy: 20,
    });
    expect(far.eligible).toBe(false);
    expect(far.distanceM).toBeGreaterThan(100);
    const blurry = await mockApi.checkCampaignEligibility({
      spotId: 100002,
      ...shop,
      accuracy: 150,
    });
    expect(blurry.eligible).toBe(false);
  });

  it('一般の利用者は管理者の操作ができない（BR-25）', async () => {
    await expect(mockApi.getApplications()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('申請 → 管理者の承認でお店とキャンペーンができ、操作が記録される（BR-26、BR-29）', async () => {
    mockApi.signInAs('mock-user-hanako');
    const { code } = await mockApi.issueShopInvite(1);
    mockApi.signInAsTaro();
    const { id } = await mockApi.submitApplication({
      inviteCode: code,
      shopName: '確認の店',
      introduction: '',
      contactName: '太郎',
      contactEmail: 'taro@example.com',
      contactPhone: '076-000-0000',
      campaignDraft: {
        id: null,
        title: '題名',
        benefit: '特典',
        notice: '',
        description: '',
        imagePath: null,
        startsOn: '2026-11-10',
        endsOn: '2026-11-30',
      },
    });
    await expect(
      mockApi.submitApplication({
        inviteCode: null,
        shopName: '2つ目',
        introduction: '',
        contactName: 'x',
        contactEmail: 'x@example.com',
        contactPhone: '0',
        campaignDraft: null,
      }),
    ).rejects.toMatchObject({ code: 'LIMIT_REACHED' });
    expect((await mockApi.getMyApplication())?.status).toBe('pending');

    mockApi.signInAs('mock-user-hanako');
    const list = await mockApi.getApplications();
    expect(list.map((a) => a.status).slice(0, 2)).toEqual(['pending', 'pending']);
    await mockApi.reviewApplication({ id, approve: true });
    expect((await mockApi.getSpot(1))?.hasActiveCampaign).toBe(true);
    await mockApi.setShopStatus('mock-shop-1', 'suspended', '確認');
    expect((await mockApi.getSpot(100002))?.hasActiveCampaign).toBe(false);
    expect(mockApi.adminActionsForTest().map((a) => a.action)).toEqual([
      'issue_invite',
      'approve_application',
      'suspend_shop',
    ]);

    mockApi.signInAsTaro();
    expect((await mockApi.getCurrentUser())?.role).toBe('official');
    expect((await mockApi.getMyShop())?.campaign?.title).toBe('題名');
  });

  // （v28、K78）申請コード
  const applyInput = {
    shopName: '確認の店',
    introduction: '',
    contactName: '太郎',
    contactEmail: 'taro@example.com',
    contactPhone: '076-000-0000',
    campaignDraft: null,
  };

  it('申請コード：形式と期限、発行し直すと前のコードは使えない（BR-26）', async () => {
    mockApi.signInAs('mock-user-hanako');
    const first = await mockApi.issueShopInvite(1);
    expect(first.code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    const days = (Date.parse(first.expiresAt) - Date.now()) / (24 * 60 * 60 * 1000);
    expect(Math.round(days)).toBe(30);
    const second = await mockApi.issueShopInvite(1);
    const list = await mockApi.getShopInvites();
    expect(list.filter((i) => i.spot.id === 1).map((i) => i.status)).toEqual(['unused', 'revoked']);
    // お店があるスポットには発行できない
    await expect(mockApi.issueShopInvite(100002)).rejects.toMatchObject({
      code: 'LIMIT_REACHED',
    });

    mockApi.signInAsTaro();
    await expect(mockApi.checkShopInvite(first.code)).rejects.toMatchObject({
      code: 'INVITE_INVALID',
    });
    // 小文字やハイフンが入っても通る。確かめただけでは使ったことにならない
    const lower = `${second.code.slice(0, 4)}-${second.code.slice(4)}`.toLowerCase();
    await expect(mockApi.checkShopInvite(lower)).resolves.toMatchObject({ spotId: 1 });
    await expect(mockApi.checkShopInvite(second.code)).resolves.toMatchObject({ spotId: 1 });
  });

  it('申請コード：使うと使用済みになり、ほかの人は使えない。申請し直しはコードが要らない', async () => {
    await expect(
      mockApi.submitApplication({ ...applyInput, inviteCode: 'WRONG234' }),
    ).rejects.toMatchObject({ code: 'INVITE_INVALID' });
    const { id } = await mockApi.submitApplication({ ...applyInput, inviteCode: 'kanazawa' });
    expect((await mockApi.getMyApplication())?.spot.id).toBe(13);

    mockApi.signInAs('mock-user-hanako');
    expect((await mockApi.getShopInvites())[0]).toMatchObject({
      status: 'used',
      usedByName: 'テスト太郎',
    });
    await expect(mockApi.revokeShopInvite('mock-invite-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await mockApi.reviewApplication({ id, approve: false, reason: '確認' });

    mockApi.signInAsTaro();
    await expect(
      mockApi.submitApplication({ ...applyInput, inviteCode: null }),
    ).resolves.toMatchObject({ id: expect.any(String) });
    expect((await mockApi.getMyApplication())?.spot.id).toBe(13);
  });

  it('申請コード：1時間に10回間違えると、正しいコードでも止まる', async () => {
    for (let n = 0; n < 10; n += 1) {
      await expect(mockApi.checkShopInvite('WRONG234')).rejects.toMatchObject({
        code: 'INVITE_INVALID',
      });
    }
    await expect(mockApi.checkShopInvite('KANAZAWA')).rejects.toMatchObject({
      code: 'TOO_MANY_ATTEMPTS',
    });
  });

  it('申請コード：管理者だけが発行・取り消しでき、操作が記録される（BR-29）', async () => {
    await expect(mockApi.issueShopInvite(1)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(mockApi.getShopInvites()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    mockApi.signInAs('mock-user-hanako');
    await mockApi.revokeShopInvite('mock-invite-1');
    expect((await mockApi.getShopInvites())[0].status).toBe('revoked');
    expect(mockApi.adminActionsForTest().map((a) => a.action)).toEqual(['revoke_invite']);
  });

  it('お店は自分のお店のスポットに投稿できない（BR-28）', async () => {
    mockApi.signInAs('mock-user-shop');
    const { path } = await mockApi.uploadSpotPostImage(
      new File(['x'], 'a.jpg', { type: 'image/jpeg' }),
    );
    await expect(
      mockApi.saveSpotPost({
        id: null,
        spotId: 100002,
        body: 'x',
        imagePaths: [path],
        position: null,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
