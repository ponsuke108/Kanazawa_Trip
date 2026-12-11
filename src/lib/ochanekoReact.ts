// （v33、K84）おちゃねこを、操作の結果に反応させる（7.10）。
// 成功のトーストで喜んで跳ね、エラーのトーストでしょんぼり縮む。トーストの部品（ToastProvider）から呼ぶ
export type OchanekoReaction = 'joy' | 'sad';

export const OCHANEKO_REACT_EVENT = 'ochaneko-react';

// 画面を移る直前に出たトースト（ログインして移る、など）にも、移った先で反応できるよう少し覚えておく
const KEEP_MS = 2000;
let last: { reaction: OchanekoReaction; at: number } | null = null;

export function reactOchaneko(reaction: OchanekoReaction) {
  last = { reaction, at: Date.now() };
  window.dispatchEvent(
    new CustomEvent<OchanekoReaction>(OCHANEKO_REACT_EVENT, { detail: reaction }),
  );
}

// 移った先のおちゃねこが、出てきたときに見る（消さない。描き直しで何度呼んでも同じ答え）
export function peekRecentReaction(now = Date.now()): OchanekoReaction | null {
  if (!last || now - last.at > KEEP_MS) return null;
  return last.reaction;
}

// 見終わったら消す。同じ反応を、次の画面でまたしないように
export function clearRecentReaction() {
  last = null;
}

// 受け取って消す
export function takeRecentReaction(now = Date.now()): OchanekoReaction | null {
  const reaction = peekRecentReaction(now);
  last = null;
  return reaction;
}

// トーストの種類から反応を決める。お知らせ（info）には反応しない
export function reactionOfToast(type: 'success' | 'error' | 'info'): OchanekoReaction | null {
  if (type === 'success') return 'joy';
  if (type === 'error') return 'sad';
  return null;
}
