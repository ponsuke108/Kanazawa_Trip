import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { MascotSprite } from '@/components/common/MascotSprite';
import { Ochaneko } from '@/constants/ochaneko';
import { ActionIcons } from '@/lib/icons';
import { ochanekoHint, ochanekoLine } from '@/lib/ochaneko';
import {
  clearRecentReaction,
  OCHANEKO_REACT_EVENT,
  peekRecentReaction,
  takeRecentReaction,
  type OchanekoReaction,
} from '@/lib/ochanekoReact';
import {
  setOchanekoHidden,
  useOchanekoHidden,
  useOchanekoOff,
  useOchanekoSide,
} from '@/lib/ochanekoSetting';
import styles from './OchanekoGuide.module.css';

type Props = {
  // 下に固定されたものの上に出す（スマホ・タブレット）。PC は画面の左下
  above: 'none' | 'tabbar' | 'actionbar' | 'both';
};

const AUTO_CLOSE_MS = 8000;

// （v33、K84）体ごとの動き。arrive：画面を移ると下からひょこっと出る。wave：初めての画面では、出たあと左右にゆれて手をふる。
// joy：成功で跳ねる。sad：エラーでしょんぼり縮む（7.10）
type Mood = 'arrive' | 'wave' | OchanekoReaction;
// 自分から話しかけるのは、その画面を初めて開いたときだけ（読み込み直すまで覚えておく）
const greeted = new Set<string>();

// （v21）ログインしたあと、どの画面でも左下にいる「おちゃねこ」（7.10、K73）。
// 画面を初めて開くとその画面のヒントを吹き出しで話し、押すたびにヒントと金沢の豆知識をかわりばんこに話す
export function OchanekoGuide({ above }: Props) {
  const { pathname } = useLocation();
  const hidden = useOchanekoHidden();
  // （v31、K82）マイページかフッターの設定で「表示しない」にしたら、札も出さない
  const off = useOchanekoOff();
  // （v34、K85）左下か右下（マイページとフッターの設定）
  const side = useOchanekoSide();
  const [text, setText] = useState<string | null>(null);
  const [byUser, setByUser] = useState(false);
  const count = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  // （v33、K84）画面を移ると出迎える。移る直前に成功やエラーがあったら、そちらに反応する。
  // まだ話していない画面（初めての画面）なら手をふる。ヒントの useEffect が greeted に足す前に、描くときに決める
  const arrivalMood = (): Mood =>
    peekRecentReaction() ?? (greeted.has(pathname) ? 'arrive' : 'wave');
  // key を変えて、同じ動きでも最初からやり直す。path が変わったら、描くときに出迎えをやり直す
  const [mood, setMood] = useState(() => ({ kind: arrivalMood(), key: 0, path: pathname }));
  if (mood.path !== pathname) {
    setMood({ kind: arrivalMood(), key: mood.key + 1, path: pathname });
  }
  const play = (kind: Mood) => setMood((m) => ({ ...m, kind, key: m.key + 1 }));

  const say = (line: string, fromUser: boolean) => {
    setText(line);
    setByUser(fromUser);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setText(null), AUTO_CLOSE_MS);
  };

  // 出迎えで見た反応は、見終わったら消す（次の画面でまた跳ねないように）
  useEffect(() => {
    clearRecentReaction();
  }, [pathname]);

  // （v33、K84）成功・エラーのトーストに反応する
  useEffect(() => {
    const onReact = (e: Event) => {
      takeRecentReaction();
      play((e as CustomEvent<OchanekoReaction>).detail);
    };
    window.addEventListener(OCHANEKO_REACT_EVENT, onReact);
    return () => window.removeEventListener(OCHANEKO_REACT_EVENT, onReact);
  }, []);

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
        className={`${styles.restore} ${styles[above]} ${side === 'right' ? styles.right : ''}`}
        onClick={() => setOchanekoHidden(false)}
      >
        <span key={mood.key} className={`${styles.body} ${styles[mood.kind]}`}>
          <MascotSprite className={styles.mini} />
        </span>
        {/* （v31、K82）スマホ・タブレットは猫の顔だけの丸にし、文字は読み上げだけにする */}
        <span className={styles.restoreLabel}>{Ochaneko.name}を出す</span>
      </button>
    );
  }

  return (
    <div className={`${styles.guide} ${styles[above]} ${side === 'right' ? styles.right : ''}`}>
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
        <span key={mood.key} className={`${styles.body} ${styles[mood.kind]}`}>
          <MascotSprite className={styles.sprite} />
        </span>
      </button>
    </div>
  );
}
