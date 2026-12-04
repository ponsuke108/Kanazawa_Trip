import { useCallback, useContext } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { LoginPromptContext } from '@/hooks/loginPromptContext';

// （v28、K79）7.6 useRequireLogin：() → (action) => void。
// ログインしていれば action をそのまま行い、ゲストならログインの確認ダイアログ（6.5）を出す（BR-14）。
// ログインして戻ったあと、押した操作は自動では行わない（もう一度押してもらう）
export function useRequireLogin(): (action: () => void) => void {
  const { user } = useAuth();
  const prompt = useContext(LoginPromptContext);
  if (!prompt) throw new Error('useRequireLogin は LoginPromptProvider の中で使ってください');
  return useCallback(
    (action: () => void) => {
      if (user) action();
      else prompt.open();
    },
    [user, prompt],
  );
}
