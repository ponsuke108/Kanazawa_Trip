import { describe, expect, it } from 'vitest';
import { guestRedirect, safeRedirect } from '@/lib/redirect';

describe('safeRedirect（BR-14）', () => {
  it('サイト内のURLはそのまま', () => {
    expect(safeRedirect('/plans/abc?x=1')).toBe('/plans/abc?x=1');
  });
  it('なければホーム', () => {
    expect(safeRedirect(null)).toBe('/');
  });
  it('外部や // で始まるものはホーム', () => {
    expect(safeRedirect('https://example.com')).toBe('/');
    expect(safeRedirect('//example.com')).toBe('/');
    expect(safeRedirect('/\\example.com')).toBe('/');
  });
});

describe('guestRedirect（v28、K79）', () => {
  it('ゲストの使える画面ならそこへ', () => {
    expect(guestRedirect('/plans/abc')).toBe('/plans/abc');
    expect(guestRedirect('/plans/abc/navi')).toBe('/plans/abc/navi');
    expect(guestRedirect('/search/results?tags=1')).toBe('/search/results?tags=1');
    expect(guestRedirect('/spots/8')).toBe('/spots/8');
    expect(guestRedirect('/map?spot=8')).toBe('/map?spot=8');
  });
  it('ログインの要る画面や外部はホーム', () => {
    expect(guestRedirect('/mypage')).toBe('/');
    expect(guestRedirect('/plans/new?step=blocks')).toBe('/');
    expect(guestRedirect('/plans/abc/edit')).toBe('/');
    expect(guestRedirect('/posts/new?spot=8')).toBe('/');
    expect(guestRedirect('/create')).toBe('/');
    expect(guestRedirect('//example.com')).toBe('/');
    expect(guestRedirect(null)).toBe('/');
  });
});
