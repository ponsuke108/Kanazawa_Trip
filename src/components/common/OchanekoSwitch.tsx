import { MascotSprite } from '@/components/common/MascotSprite';
import { Ochaneko } from '@/constants/ochaneko';
import { setOchanekoOff, useOchanekoOff } from '@/lib/ochanekoSetting';
import styles from './OchanekoSwitch.module.css';

type Props = {
  // 置く地の色。surface：白い地（マイページ）、onBrand：臙脂の地（フッター）
  tone?: 'surface' | 'onBrand';
};

// （v31、K82）左下のおちゃねこを出す・出さないの切り替え（7.10）。マイページとフッターに置く
export function OchanekoSwitch({ tone = 'surface' }: Props) {
  const off = useOchanekoOff();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!off}
      className={`${styles.switch} ${styles[tone]}`}
      onClick={() => setOchanekoOff(!off)}
    >
      <MascotSprite className={styles.mini} />
      <span className={styles.text}>
        <span className={styles.label}>{Ochaneko.name}を左下に出す</span>
        <span className={styles.hint}>{off ? '出していません' : '出しています'}</span>
      </span>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
    </button>
  );
}
