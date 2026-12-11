import styles from './MizuhikiArt.module.css';

type Props = { className?: string };

// （v29、K80。v32 で NorenArt から分けた）水引：紅白と金の、あわじ結び風の結び目。区切りの飾り（7.11）。
// コードで描いた SVG。飾りなので読み上げない
export function MizuhikiArt({ className }: Props) {
  return (
    <svg className={className} viewBox="0 0 48 18" aria-hidden="true" focusable="false">
      <g fill="none" strokeWidth="1.3" strokeLinecap="round">
        <path className={styles.red} d="M24 9C17 0 5 2 7 9s10 7 17 0" />
        <path className={styles.red} d="M24 9c7-9 19-7 17 0s-10 7-17 0" />
        <path className={styles.gold} d="M24 9c-6-6-14-5-13 0s7 5 13 0" />
        <path className={styles.gold} d="M24 9c6-6 14-5 13 0s-7 5-13 0" />
        <path className={styles.gold} d="M21 10l-7 8M27 10l7 8" />
      </g>
    </svg>
  );
}
