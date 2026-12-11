import { spotPhotoCredit, type SpotPhoto } from '@/constants/spotPhotos';
import type { Spot } from '@/types/models';

export type PlanCover = {
  spotName: string; // 写真がないときの札に書く名前
  imageUrl: string | null;
  credit: SpotPhoto | null; // K65 の写真のときだけ。投稿の写真には作者を出さない
};

// （v34、K85）写真のないプランのカードの表紙（7.4）。
// プランのスポットを順に見て、起点（金沢駅、金沢工業大学など）ではない最初のスポットの写真を使う。
// 起点のほかに写真のあるスポットがなければ、起点の写真。どれも写真がなければ、札にその名前を書く。
// 同じ名前のスポットが複数あるときは、開発側が登録したものを先にする
export function planCover(spotNames: readonly string[], spots: readonly Spot[]): PlanCover | null {
  const found = spotNames
    .map((name) => {
      const same = spots.filter((s) => s.name === name);
      return same.find((s) => s.source === 'curated') ?? same[0];
    })
    .filter((s) => s !== undefined);
  const sights = found.filter((s) => s.spotType !== 'hub');
  const withPhoto =
    sights.find((s) => s.latestImageUrl !== null) ?? found.find((s) => s.latestImageUrl !== null);
  if (withPhoto) {
    return {
      spotName: withPhoto.name,
      imageUrl: withPhoto.latestImageUrl,
      credit: spotPhotoCredit(withPhoto),
    };
  }
  const name = sights[0]?.name ?? spotNames[0];
  return name ? { spotName: name, imageUrl: null, credit: null } : null;
}
