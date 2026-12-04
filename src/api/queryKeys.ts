// TanStack Query のキー（要件定義書 11.2）。画面はここのキーだけを使う
export const queryKeys = {
  tags: ['tags'] as const,
  spots: ['spots'] as const,
  // （v11）
  spot: {
    detail: (spotId: number) => ['spots', 'detail', spotId] as const,
    posts: (spotId: number) => ['spots', 'posts', spotId] as const,
  },
  places: (query: string) => ['places', query] as const,
  lists: {
    all: ['lists'] as const,
    detail: (listId: string) => ['lists', 'detail', listId] as const,
  },
  posts: {
    mine: ['posts', 'mine'] as const,
  },
  shared: (token: string) => ['shared', token] as const,
  // （v11 第3段階。11.2）操作のあとは spots、shop、applications、admin 全体を無効にする
  shop: {
    all: ['shop'] as const,
    mine: ['shop', 'mine'] as const,
  },
  applications: {
    all: ['applications'] as const,
    mine: ['applications', 'mine'] as const,
  },
  admin: {
    all: ['admin'] as const,
    applications: ['admin', 'applications'] as const,
    application: (id: string) => ['admin', 'applications', id] as const,
    shops: ['admin', 'shops'] as const,
    posts: ['admin', 'posts'] as const,
    invites: ['admin', 'invites'] as const, // （v28、K78）
  },
  reward: (rewardId: string) => ['shop', 'reward', rewardId] as const,
  plans: {
    all: ['plans'] as const,
    search: (tagIds: number[]) => ['plans', 'search', tagIds] as const,
    // （v25）type は rankingKey()（overall、minor、season-winter、tag-3 など）
    ranking: (type: string, limit: number) => ['plans', 'ranking', type, limit] as const,
    detail: (planId: string) => ['plans', 'detail', planId] as const,
    mine: ['plans', 'mine'] as const,
    liked: ['plans', 'liked'] as const,
    bySpot: (spotId: number) => ['plans', 'bySpot', spotId] as const,
  },
  likes: {
    has: (planId: string) => ['likes', 'has', planId] as const,
  },
};

// 再取得までの時間（11.2）
export const STALE_TIME = {
  never: Infinity,
  default: 30_000,
};
