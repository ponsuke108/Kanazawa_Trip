// （v25）ランキングの選び方（BR-11、6.4 S-10、K76）

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type RankingChoice =
  | { type: 'overall' }
  | { type: 'minor' }
  | { type: 'season'; season: Season }
  | { type: 'tag'; tagId: number };

export const RANKING_PAGE = 20; // 「もっと見る」で増やす件数
export const RANKING_MAX = 100; // いちばん多く出す件数

// 季節の月（年は問わない）。冬は12月・1月・2月
export const SEASON_MONTHS: Record<Season, number[]> = {
  spring: [3, 4, 5],
  summer: [6, 7, 8],
  autumn: [9, 10, 11],
  winter: [12, 1, 2],
};

export const SEASON_LABELS: Record<Season, string> = {
  spring: '春',
  summer: '夏',
  autumn: '秋',
  winter: '冬',
};

export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

// 日本の時間での今の季節
export function currentSeason(now: Date = new Date()): Season {
  const month = Number(
    new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'Asia/Tokyo' }).format(now),
  );
  return SEASONS.find((s) => SEASON_MONTHS[s].includes(month)) ?? 'spring';
}

// URL の `type`（と `tag`）から選び方を読む。わからないときは総合
export function parseRankingChoice(params: URLSearchParams): RankingChoice {
  const type = params.get('type');
  if (type === 'minor') return { type: 'minor' };
  if (type && (SEASONS as string[]).includes(type))
    return { type: 'season', season: type as Season };
  if (type === 'tag') {
    const tagId = Number(params.get('tag'));
    if (Number.isInteger(tagId) && tagId > 0) return { type: 'tag', tagId };
  }
  return { type: 'overall' };
}

// 選び方を URL の値にする
export function rankingParams(choice: RankingChoice): Record<string, string> {
  if (choice.type === 'season') return { type: choice.season };
  if (choice.type === 'tag') return { type: 'tag', tag: String(choice.tagId) };
  return { type: choice.type };
}

// 一覧のキャッシュのかぎ・ボタンの区別に使う、選び方の名前
export function rankingKey(choice: RankingChoice): string {
  if (choice.type === 'season') return `season-${choice.season}`;
  if (choice.type === 'tag') return `tag-${choice.tagId}`;
  return choice.type;
}
