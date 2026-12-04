import { createContext } from 'react';

// （v28、K79）ログインの確認ダイアログを開く（7.6 useRequireLogin）
export type LoginPromptValue = { open: () => void };

export const LoginPromptContext = createContext<LoginPromptValue | null>(null);
