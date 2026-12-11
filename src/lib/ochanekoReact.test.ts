import { describe, expect, it } from 'vitest';
import {
  clearRecentReaction,
  peekRecentReaction,
  reactionOfToast,
  reactOchaneko,
  takeRecentReaction,
} from './ochanekoReact';

// テストは node で動くので、イベントを送る window だけをまねる
Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true });

describe('おちゃねこの反応（v33、K84）', () => {
  it('成功は喜ぶ、エラーはしょんぼり、お知らせには反応しない', () => {
    expect(reactionOfToast('success')).toBe('joy');
    expect(reactionOfToast('error')).toBe('sad');
    expect(reactionOfToast('info')).toBeNull();
  });

  it('画面を移った先でも、2秒以内なら1回だけ受け取れる', () => {
    reactOchaneko('joy');
    expect(takeRecentReaction()).toBe('joy');
    expect(takeRecentReaction()).toBeNull();
  });

  it('2秒より前の反応は受け取らない', () => {
    reactOchaneko('sad');
    expect(takeRecentReaction(Date.now() + 2500)).toBeNull();
  });

  it('見るだけなら何度でも同じ答え。消したらもう見えない', () => {
    reactOchaneko('joy');
    expect(peekRecentReaction()).toBe('joy');
    expect(peekRecentReaction()).toBe('joy');
    clearRecentReaction();
    expect(peekRecentReaction()).toBeNull();
  });
});
