import styles from './NorenArt.module.css';

type Props = { className?: string };

// （v29、K80）S-12 ののれんまわりの飾りの絵（7.7、7.11）。コードで描いた SVG。飾りなので読み上げない

// 梅鉢の紋：輪の中に、5つの花びらの丸と、まん中の丸。のれんの1枚目に白く抜く。線と面は currentColor
export function UmebachiArt({ className }: Props) {
  return (
    <svg
      className={className}
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="20" cy="20" r="18.5" strokeWidth="1.2" />
      <g strokeWidth="1.3">
        <circle cx="20" cy="10.6" r="5.6" />
        <circle cx="28.9" cy="17.1" r="5.6" />
        <circle cx="25.5" cy="27.6" r="5.6" />
        <circle cx="14.5" cy="27.6" r="5.6" />
        <circle cx="11.1" cy="17.1" r="5.6" />
      </g>
      <circle cx="20" cy="20" r="3.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

// 提灯：上下の黒い枠と、和紙の胴。胴の横に竹の骨。字は外から HTML で重ねる
export function LanternArt({ className }: Props) {
  return (
    <svg
      className={`${styles.lantern} ${className ?? ''}`}
      viewBox="0 0 32 52"
      aria-hidden="true"
      focusable="false"
    >
      <path className={styles.lanternCord} d="M16 0v5" />
      <rect className={styles.lanternCap} x="9" y="4" width="14" height="4" rx="1" />
      <rect className={styles.lanternBody} x="3" y="8" width="26" height="36" rx="12" />
      <g className={styles.lanternRib}>
        <path d="M5 14h22M3.6 20h24.8M3 26h26M3.6 32h24.8M5 38h22" />
      </g>
      <rect className={styles.lanternCap} x="9" y="44" width="14" height="4" rx="1" />
      <path className={styles.lanternCord} d="M16 48v4" />
    </svg>
  );
}

// 水引：紅白と金の、あわじ結び風の結び目。区切りの飾りに使う
export function MizuhikiArt({ className }: Props) {
  return (
    <svg
      className={`${styles.mizuhiki} ${className ?? ''}`}
      viewBox="0 0 48 18"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" strokeWidth="1.3" strokeLinecap="round">
        <path className={styles.mizuhikiRed} d="M24 9C17 0 5 2 7 9s10 7 17 0" />
        <path className={styles.mizuhikiRed} d="M24 9c7-9 19-7 17 0s-10 7-17 0" />
        <path className={styles.mizuhikiGold} d="M24 9c-6-6-14-5-13 0s7 5 13 0" />
        <path className={styles.mizuhikiGold} d="M24 9c6-6 14-5 13 0s-7 5-13 0" />
        <path className={styles.mizuhikiGold} d="M21 10l-7 8M27 10l7 8" />
      </g>
    </svg>
  );
}

// 抹茶碗：大樋焼の飴色の茶碗に、お抹茶。上に2すじの湯気が立つ
export function MatchaBowlArt({ className }: Props) {
  return (
    <svg
      className={`${styles.bowl} ${className ?? ''}`}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <g className={styles.steam} fill="none" strokeWidth="1.4" strokeLinecap="round">
        <path d="M12 13c-2-3 2-4 0-8" />
        <path d="M19 13c-2-3 2-4 0-8" />
      </g>
      <ellipse className={styles.matcha} cx="16" cy="17" rx="12" ry="2.6" />
      <path className={styles.bowlBody} d="M4 17h24c0 7-5 12-12 12S4 24 4 17Z" />
      <path className={styles.bowlRim} d="M4 17h24" />
      <rect className={styles.bowlBody} x="12" y="28" width="8" height="2.5" rx="1" />
    </svg>
  );
}
