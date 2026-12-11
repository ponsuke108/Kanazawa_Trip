import { useSyncExternalStore } from 'react';

// （v31、K82）左下のおちゃねこの設定（7.10）。ブラウザに覚えておき、どの画面にもすぐ反映する。
// しまう：小さな札にする。表示しない：札も出さない（マイページとフッターの設定から戻せる）
const HIDDEN_KEY = 'ochaneko-hidden';
const OFF_KEY = 'ochaneko-off';
// （v34、K85）出す場所。左下（はじめ）か右下
const RIGHT_KEY = 'ochaneko-right';
const EVENT = 'ochaneko-setting';

// 保存できないブラウザでも、読み込み直すまでは選んだとおりにする
const memory = new Map<string, boolean>();

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return memory.get(key) ?? false;
  }
}

function write(key: string, on: boolean) {
  memory.set(key, on);
  try {
    if (on) window.localStorage.setItem(key, '1');
    else window.localStorage.removeItem(key);
  } catch {
    // 保存できなくても、memory で覚えておく
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export const isOchanekoHidden = () => read(HIDDEN_KEY);
export const setOchanekoHidden = (hidden: boolean) => write(HIDDEN_KEY, hidden);
export const isOchanekoOff = () => read(OFF_KEY);

// 表示しないを選ぶ・やめる。やめたときは、しまう前の大きな猫に戻す
export function setOchanekoOff(off: boolean) {
  if (!off) write(HIDDEN_KEY, false);
  write(OFF_KEY, off);
}

export function useOchanekoHidden(): boolean {
  return useSyncExternalStore(subscribe, isOchanekoHidden, () => false);
}

export function useOchanekoOff(): boolean {
  return useSyncExternalStore(subscribe, isOchanekoOff, () => false);
}

// （v34、K85）出す場所：左下か右下。ブラウザに覚えておく
export type OchanekoSide = 'left' | 'right';
export const getOchanekoSide = (): OchanekoSide => (read(RIGHT_KEY) ? 'right' : 'left');
export const setOchanekoSide = (side: OchanekoSide) => write(RIGHT_KEY, side === 'right');

export function useOchanekoSide(): OchanekoSide {
  return useSyncExternalStore(subscribe, getOchanekoSide, (): OchanekoSide => 'left');
}
