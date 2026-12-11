import type { Tag } from '@/types/models';

// （v30、K81）タグのまとまりと見出し。S-02・S-08 のタグ選択と S-10 の札は、この順で並べる（6.4、9.2）
export const TAG_GROUPS: ReadonlyArray<{ group: Tag['group']; label: string }> = [
  { group: 'spot', label: '見どころ' },
  { group: 'companion', label: '誰と' },
  { group: 'style', label: '旅のしかた' },
  { group: 'weather', label: '天気' },
];
