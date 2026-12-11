import { describe, expect, it } from 'vitest';
import type { Spot } from '@/types/models';
import { planCover } from './planCover';

function spot(id: number, name: string, over: Partial<Spot> = {}): Spot {
  return {
    id,
    name,
    description: null,
    lat: 36.5,
    lng: 136.6,
    placeId: null,
    spotType: 'major',
    area: null,
    isActive: true,
    source: 'curated',
    address: null,
    placeKind: null,
    postCount: 0,
    latestImageUrl: null,
    hasActiveCampaign: false,
    ...over,
  };
}

// id 1（金沢駅）と id 2（近江町市場）は K65 の写真がある
const station = spot(1, '金沢駅', { spotType: 'hub', latestImageUrl: '/spot-photos/1.jpg' });
const market = spot(2, '近江町市場', { latestImageUrl: '/spot-photos/2.jpg' });
const noPhoto = spot(500, '小さな寺', { spotType: 'minor' });

describe('写真のないプランの表紙（v34、K85）', () => {
  it('起点ではない最初のスポットの写真を使い、K65 の写真なら出典も返す', () => {
    const cover = planCover(['金沢駅', '近江町市場'], [station, market]);
    expect(cover?.spotName).toBe('近江町市場');
    expect(cover?.imageUrl).toBe('/spot-photos/2.jpg');
    expect(cover?.credit?.author).toBe('DimiTalen');
  });

  it('写真のないスポットは飛ばして、次の写真のあるスポットを使う', () => {
    expect(
      planCover(['金沢駅', '小さな寺', '近江町市場'], [station, noPhoto, market])?.spotName,
    ).toBe('近江町市場');
  });

  it('起点にしか写真がなければ、起点の写真を使う', () => {
    expect(planCover(['金沢駅', '小さな寺'], [station, noPhoto])?.imageUrl).toBe(
      '/spot-photos/1.jpg',
    );
  });

  it('どれも写真がなければ、起点ではない最初のスポット名を札に書く', () => {
    const cover = planCover(['小さな寺'], [noPhoto]);
    expect(cover).toEqual({ spotName: '小さな寺', imageUrl: null, credit: null });
  });

  it('投稿の写真には出典を出さない', () => {
    const posted = spot(2, '近江町市場', { latestImageUrl: 'https://x/storage/post.jpg' });
    expect(planCover(['近江町市場'], [posted])?.credit).toBeNull();
  });

  it('スポットがなければ null', () => {
    expect(planCover([], [])).toBeNull();
  });
});
