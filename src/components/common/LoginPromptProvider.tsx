import { useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { GuestMessages } from '@/constants/messages';
import { LoginPromptContext } from '@/hooks/loginPromptContext';

// （v28、K79）ゲストがログインの要るボタンを押したときの確認ダイアログ（6.5、BR-14）。
// 「ログイン・登録」で、今の画面を redirect に付けて S-12 へ。「やめる」で閉じる
export function LoginPromptProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const value = useMemo(() => ({ open: () => setOpen(true) }), []);

  const goLogin = () => {
    setOpen(false);
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
    navigate(`/login?redirect=${redirect}`);
  };

  return (
    <LoginPromptContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={open}
        title={GuestMessages.loginTitle}
        message={GuestMessages.loginBody}
        confirmLabel={GuestMessages.loginButton}
        cancelLabel={GuestMessages.cancel}
        onConfirm={goLogin}
        onCancel={() => setOpen(false)}
      />
    </LoginPromptContext.Provider>
  );
}
