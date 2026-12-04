import { describe, expect, it } from 'vitest';
import { currentSeason, parseRankingChoice, rankingKey, rankingParams } from '@/lib/ranking';

describe('ランキングの選び方（v25、K76）', () => {
  it('日本の時間で今の季節を決める（冬は12〜2月）', () => {
    expect(currentSeason(new Date('2026-12-04T03:00:00Z'))).toBe('winter');
    expect(currentSeason(new Date('2026-02-28T14:59:00Z'))).toBe('winter');
    expect(currentSeason(new Date('2026-02-28T15:00:00Z'))).toBe('spring'); // 日本では3月1日
    expect(currentSeason(new Date('2026-07-01T00:00:00Z'))).toBe('summer');
    expect(currentSeason(new Date('2026-10-01T00:00:00Z'))).toBe('autumn');
  });

  it('URL の type と tag から読む。わからないときは総合', () => {
    const read = (q: string) => parseRankingChoice(new URLSearchParams(q));
    expect(read('')).toEqual({ type: 'overall' });
    expect(read('type=minor')).toEqual({ type: 'minor' });
    expect(read('type=winter')).toEqual({ type: 'season', season: 'winter' });
    expect(read('type=tag&tag=3')).toEqual({ type: 'tag', tagId: 3 });
    expect(read('type=tag&tag=abc')).toEqual({ type: 'overall' });
    expect(read('type=xyz')).toEqual({ type: 'overall' });
  });

  it('URL の値とかぎに戻せる', () => {
    expect(rankingParams({ type: 'season', season: 'spring' })).toEqual({ type: 'spring' });
    expect(rankingParams({ type: 'tag', tagId: 5 })).toEqual({ type: 'tag', tag: '5' });
    expect(rankingKey({ type: 'tag', tagId: 5 })).toBe('tag-5');
    expect(rankingKey({ type: 'minor' })).toBe('minor');
  });
});
