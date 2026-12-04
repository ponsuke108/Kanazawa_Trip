import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { GuestMessages } from '@/constants/messages';
import { Logo } from '@/components/common/Logo';
import { MainMenuItems, isMenuItemActive } from '@/components/common/mainMenu';
import { ActionIcons } from '@/lib/icons';
import styles from './SiteHeader.module.css';

type Props = {
  onPhone?: boolean; // スマホ・タブレットでも出す（S-01 ホーム）。ほかの画面は PC だけ
  phoneRight?: ReactNode; // スマホ・タブレットで右に出すボタン（S-01 のマイページ）。PC はメニューがあるので出さない
  menu?: boolean; // メニューを出す。ログインしていない人が見る S-24 では出さない
  guest?: boolean; // （v28、K79）ゲスト。マイページの代わりに「ログイン」を出す
};

// サイトのヘッダー（6.1、7.8、v23）。左にロゴ、PC は右に5つのメニュー（mainMenu.ts。下部タブと同じ項目）。
// スマホ・タブレットのメニューは下部タブ（BottomTabBar）なので、ここには出さない
export function SiteHeader({ onPhone = false, phoneRight, menu = true, guest = false }: Props) {
  const { pathname, search } = useLocation();
  const LoginIcon = ActionIcons.login;
  // ゲストは、マイページの代わりに「ログイン」→ /login?redirect=今の画面（6.1）
  const items = guest ? MainMenuItems.filter((m) => m.to !== '/mypage') : MainMenuItems;
  return (
    <header className={`${styles.header} ${onPhone ? styles.onPhone : ''}`}>
      <div className={styles.inner}>
        <Link to="/" className={styles.site} aria-label="旅ノート金沢 ホームへ">
          <Logo size="lg" seal />
        </Link>
        {phoneRight && <div className={styles.phoneRight}>{phoneRight}</div>}
        {menu && (
          <nav className={styles.nav} aria-label="メインメニュー">
            <ul className={styles.items}>
              {items.map(({ to, label, icon: Icon, match }) => {
                const active = isMenuItemActive(match, pathname);
                return (
                  <li key={to}>
                    <Link
                      to={to}
                      className={`${styles.item} ${active ? styles.active : ''}`}
                      aria-current={active ? 'page' : undefined}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{label}</span>
                    </Link>
                  </li>
                );
              })}
              {guest && (
                <li>
                  <Link
                    to={`/login?redirect=${encodeURIComponent(`${pathname}${search}`)}`}
                    className={styles.item}
                  >
                    <LoginIcon size={18} aria-hidden="true" />
                    <span>{GuestMessages.login}</span>
                  </Link>
                </li>
              )}
            </ul>
          </nav>
        )}
      </div>
    </header>
  );
}
