import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { MascotSprite } from '@/components/common/MascotSprite';
import { Ochaneko } from '@/constants/ochaneko';
import { ActionIcons } from '@/lib/icons';
import { ochanekoHint, ochanekoLine } from '@/lib/ochaneko';
import { setOchanekoHidden, useOchanekoHidden, useOchanekoOff } from '@/lib/ochanekoSetting';
import styles from './OchanekoGuide.module.css';

type Props = {
  // 下に固定されたものの上に出す（スマホ・タブレット）。PC は画面の左下
  above: 'none' | 'tabbar' | 'actionbar' | 'both';
};

const AUTO_CLOSE_MS = 8000;
// 自分から話しかけるのは、その画面を初めて開いたときだけ（読み込み直すまで覚えておく）
const greeted = new Set<string>();

// （v21）ログインしたあと、どの画面でも左下にいる「おちゃねこ」（7.10、K73）。
// 画面を初めて開くとその画面のヒントを吹き出しで話し、押すたびにヒントと金沢の豆知識をかわりばんこに話す
export function OchanekoGuide({ above }: Props) {
  const { pathname } = useLocation();
  const hidden = useOchanekoHidden();
  // （v31、K82）マイページかフッターの設定で「表示しない」にしたら、札も出さない
  const off = useOchanekoOff();
  const [text, setText] = useState<string | null>(null);
  const [byUser, setByUser] = useState(false);
  const count = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  const say = (line: string, fromUser: boolean) => {
    setText(line);
    setByUser(fromUser);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setText(null), AUTO_CLOSE_MS);
  };

  useEffect(() => {
    if (hidden || off || greeted.has(pathname)) return;
    greeted.add(pathname);
    const id = window.setTimeout(() => say(ochanekoHint(pathname), false), 600);
    return () => window.clearTimeout(id);
  }, [pathname, hidden, off]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const Close = ActionIcons.close;

  if (off) return null;

  if (hidden) {
    return (
      <button
        type="button"
        className={`${styles.restore} ${styles[above]}`}
        onClick={() => setOchanekoHidden(false)}
      >
        <MascotSprite className={styles.mini} />
        {/* （v31、K82）スマホ・タブレットは猫の顔だけの丸にし、文字は読み上げだけにする */}
        <span className={styles.restoreLabel}>{Ochaneko.name}を出す</span>
      </button>
    );
  }

  return (
    <div className={`${styles.guide} ${styles[above]}`}>
      <div className={styles.talk} role="status" aria-live={byUser ? 'polite' : 'off'}>
        {text && (
          <div className={styles.bubble}>
            <p className={styles.who}>
              {Ochaneko.name}
              <span className={styles.role}>{Ochaneko.role}</span>
            </p>
            <p className={styles.line}>{text}</p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setText(null);
                  setOchanekoHidden(true);
                }}
              >
                しまう
              </button>
              <button
                type="button"
                className={styles.close}
                aria-label="吹き出しを閉じる"
                onClick={() => setText(null)}
              >
                <Close size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
      {!text && <p className={styles.nameplate}>{Ochaneko.name}</p>}
      <button
        type="button"
        className={styles.cat}
        aria-label={`${Ochaneko.name}（${Ochaneko.role}）に話しかける`}
        onClick={() => {
          count.current += 1;
          say(ochanekoLine(pathname, count.current), true);
        }}
      >
        <MascotSprite className={styles.sprite} />
      </button>
    </div>
  );
}
