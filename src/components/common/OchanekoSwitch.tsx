import { MascotSprite } from '@/components/common/MascotSprite';
import { Ochaneko } from '@/constants/ochaneko';
import {
  setOchanekoOff,
  setOchanekoSide,
  useOchanekoOff,
  useOchanekoSide,
  type OchanekoSide,
} from '@/lib/ochanekoSetting';
import styles from './OchanekoSwitch.module.css';

type Props = {
  // 置く地の色。surface：白い地（マイページ）、onBrand：臙脂の地（フッター）
  tone?: 'surface' | 'onBrand';
};

const SIDES: { value: OchanekoSide; label: string }[] = [
  { value: 'left', label: '左下' },
  { value: 'right', label: '右下' },
];

// （v31、K82）左下のおちゃねこを出す・出さないの切り替え（7.10）。マイページとフッターに置く。
// （v34、K85）出しているときは、その下で出す場所（左下・右下）も選べる
export function OchanekoSwitch({ tone = 'surface' }: Props) {
  const off = useOchanekoOff();
  const side = useOchanekoSide();
  return (
    <div className={`${styles.wrap} ${styles[tone]}`}>
      <button
        type="button"
        role="switch"
        aria-checked={!off}
        className={styles.switch}
        onClick={() => setOchanekoOff(!off)}
      >
        <MascotSprite className={styles.mini} />
        <span className={styles.text}>
          <span className={styles.label}>{Ochaneko.name}を出す</span>
          <span className={styles.hint}>
            {off ? '出していません' : `画面の${side === 'right' ? '右下' : '左下'}に出しています`}
          </span>
        </span>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.thumb} />
        </span>
      </button>
      {!off && (
        <div className={styles.sides} role="group" aria-label={`${Ochaneko.name}を出す場所`}>
          {SIDES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={side === value}
              className={styles.side}
              onClick={() => setOchanekoSide(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
