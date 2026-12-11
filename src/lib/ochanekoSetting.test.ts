import { beforeEach, describe, expect, it } from 'vitest';
import {
  getOchanekoSide,
  setOchanekoSide,
  isOchanekoHidden,
  isOchanekoOff,
  setOchanekoHidden,
  setOchanekoOff,
} from './ochanekoSetting';

// テストは node で動くので、ブラウザの window と localStorage を小さくまねる
const store = new Map<string, string>();
const fakeWindow = Object.assign(new EventTarget(), {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});
Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true });

describe('おちゃねこの設定（v31、K82）', () => {
  beforeEach(() => window.localStorage.clear());

  it('はじめは出す', () => {
    expect(isOchanekoOff()).toBe(false);
    expect(isOchanekoHidden()).toBe(false);
  });

  it('表示しないを選ぶと覚えておく', () => {
    setOchanekoOff(true);
    expect(isOchanekoOff()).toBe(true);
    expect(window.localStorage.getItem('ochaneko-off')).toBe('1');
  });

  it('表示しないをやめると、しまう前の大きな猫に戻す', () => {
    setOchanekoHidden(true);
    setOchanekoOff(true);
    setOchanekoOff(false);
    expect(isOchanekoOff()).toBe(false);
    expect(isOchanekoHidden()).toBe(false);
  });

  it('（v34、K85）出す場所は、はじめは左下。右下を選ぶと覚えておく', () => {
    expect(getOchanekoSide()).toBe('left');
    setOchanekoSide('right');
    expect(getOchanekoSide()).toBe('right');
    setOchanekoSide('left');
    expect(window.localStorage.getItem('ochaneko-right')).toBeNull();
  });
});
