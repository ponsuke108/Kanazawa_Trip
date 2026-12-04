// BR-14：戻り先は「/」で始まるサイト内のURLだけを受け付ける（「//」で始まるものは不可）
export function safeRedirect(value: string | null): string {
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  if (value.startsWith('/login')) return '/';
  return value;
}

// （v28、K79）ゲストが開ける画面か（11.5 で RequireAuth のないもの。/plans/new と編集は除く）
const GUEST_PATHS = [
  /^\/$/,
  /^\/search(\/results)?$/,
  /^\/ranking$/,
  /^\/map$/,
  /^\/spots\/[^/]+$/,
  /^\/plans\/(?!new$)[^/]+(\/navi)?$/,
  /^\/shared\/[^/]+$/,
];

export function isGuestPath(path: string): boolean {
  const pathname = path.split(/[?#]/)[0] ?? '';
  return GUEST_PATHS.some((re) => re.test(pathname));
}

// S-12 の「ログインせずに見る」の行き先：redirect がゲストの使える画面ならそこ、そうでなければホーム（6.4 S-12）
export function guestRedirect(value: string | null): string {
  const to = safeRedirect(value);
  return isGuestPath(to) ? to : '/';
}
