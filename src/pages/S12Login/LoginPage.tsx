import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { signIn, signUp } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { AppLayout } from '@/components/common/AppLayout';
import { MascotSprite } from '@/components/common/MascotSprite';
import { Ochaneko } from '@/constants/ochaneko';
import { Button } from '@/components/common/Button';
import { IconButton } from '@/components/common/IconButton';
import { PageHeader } from '@/components/common/PageHeader';
import { PhotoBand, PhotoBackdropCredit } from '@/components/common/PhotoBackdrop';
import { GoldFlakes } from '@/components/common/GoldFlakes';
import { LanternArt, MatchaBowlArt, MizuhikiArt, UmebachiArt } from '@/components/common/NorenArt';
import { SegmentedControl } from '@/components/common/SegmentedControl';
import { TextField } from '@/components/common/TextField';
import { useToast } from '@/components/common/useToast';
import { AuthMessages, GuestMessages, Toasts, UiMessages } from '@/constants/messages';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/lib/errorMessage';
import { ActionIcons } from '@/lib/icons';
import { guestRedirect, safeRedirect } from '@/lib/redirect';
import { validateAuth, type AuthErrors } from '@/pages/S12Login/validateAuth';
import { TeaScene, type TeaState } from './TeaScene';
import styles from './LoginPage.module.css';

type Mode = 'login' | 'signup';

const MODES: Array<{ value: Mode; label: string }> = [
  { value: 'login', label: 'ログイン' },
  { value: 'signup', label: '新規登録' },
];

// お茶を点てる絵の長さ（7.7）。スキップしなければ、ログインがすぐ終わってもここまでは見せる
const BREW_MS = 3700;
const SERVE_MS = 800;
// 表示名の欄が開く長さ（LoginPage.module.css の .nameSlot と同じ）。開き終えたらボタンが見える位置まで動かす
const MODE_MS = 250;

// 待つ。skip に入れた関数を呼ぶと、待つのをやめてすぐ進む（お茶の絵をタップしてスキップするとき）
function skippableWait(ms: number, skip: { current: () => void }): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    skip.current = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 入力欄の名前（form の中で探して、カーソルを移すのに使う）
type FieldName = 'displayName' | 'email' | 'password';
const FIELD_ORDER: FieldName[] = ['displayName', 'email', 'password'];

function fieldOf(form: HTMLFormElement | null, name: FieldName): HTMLInputElement | null {
  const el = form?.elements.namedItem(name);
  return el instanceof HTMLInputElement ? el : null;
}

// 送れなかったとき、対応している端末（Android など）では短く2回震わせる
function buzz() {
  if ('vibrate' in navigator) navigator.vibrate([18, 40, 18]);
}

// Enter で次の入力欄へ進む（最後の欄では送る）
function nextOnEnter(next: FieldName) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    fieldOf(e.currentTarget.form, next)?.focus();
  };
}

// ひとことは「、」の後ろで2行に分ける
const LEAD_LINES = UiMessages.homeLead.split(/(?<=、)/);

// S-12 ログイン・登録（6.4、BR-05、BR-14）。（v29、K80）見た目は「のれん」（7.7、I-51）。
// 上は茶屋街の写真に臙脂ののれんと提灯、下は和紙の地に入力の箱。さかいに青海波と、おちゃねこ
export function LoginPage() {
  const [params, setParams] = useSearchParams();
  const mode: Mode = params.get('mode') === 'signup' ? 'signup' : 'login';
  const navigate = useNavigate();
  const toast = useToast();
  const cardRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const { setUser } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<AuthErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 送れなかった回数。増えるたびに箱を小さく揺らす（同じ動きを2つの名前で交互に付けて、毎回動かす）
  const [failed, setFailed] = useState(0);
  const [tea, setTea] = useState<TeaState | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  // お茶の絵をスキップしたか。スキップしたら、ログインが終わりしだいすぐ次の画面へ移る（7.7）
  const skipped = useRef(false);
  const skipWait = useRef<() => void>(() => {});
  const skipTea = () => {
    skipped.current = true;
    skipWait.current();
  };

  // 直しはじめたら、その欄の誤りの文を消す
  const edit = (name: FieldName, set: (v: string) => void) => (value: string) => {
    set(value);
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
    if (formError) setFormError(null);
  };

  const changeMode = (next: Mode) => {
    const p = new URLSearchParams(params);
    p.set('mode', next);
    setParams(p, { replace: true });
    setErrors({});
    setFormError(null);
    // 新規登録は欄が1つ増えて、スマホでは「登録する」が画面の外に出ることがある
    if (next === 'signup') {
      const still = reducedMotion();
      window.setTimeout(
        () =>
          cardRef.current?.scrollIntoView({
            block: 'nearest',
            behavior: still ? 'auto' : 'smooth',
          }),
        still ? 0 : MODE_MS,
      );
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget instanceof HTMLFormElement ? e.currentTarget : null;
    setFormError(null);
    const found = validateAuth({ displayName, email, password }, mode);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFailed((n) => n + 1);
      buzz();
      // 最初の誤りの欄へカーソルを移す（BR-05）
      const first = FIELD_ORDER.find((name) => found[name]);
      if (first) fieldOf(form, first)?.focus();
      return;
    }

    setSubmitting(true);
    setTea('brewing');
    skipped.current = false;
    const still = reducedMotion();
    const brewed = skippableWait(still ? 0 : BREW_MS, skipWait);
    try {
      const user =
        mode === 'login'
          ? await signIn({ email: email.trim(), password })
          : await signUp({ email: email.trim(), password, displayName: displayName.trim() });
      // 点て終えて、湯気が立つのを少し見せてから移る。スキップしたときは見せずにすぐ移る
      await brewed;
      if (!skipped.current) {
        setTea('done');
        await skippableWait(still ? 0 : SERVE_MS, skipWait);
      }
      queryClient.clear();
      toast.show({
        type: 'success',
        message: mode === 'login' ? Toasts.loggedIn : Toasts.signedUp,
      });
      navigate(safeRedirect(params.get('redirect')), { replace: true });
      setUser(user);
    } catch (err) {
      setTea(null);
      setFailed((n) => n + 1);
      buzz();
      if (isApiError(err) && err.code === 'AUTH_EMAIL_TAKEN') {
        setErrors({ email: AuthMessages.emailTaken });
        fieldOf(form, 'email')?.select();
      } else if (isApiError(err) && err.code === 'AUTH_INVALID_CREDENTIALS') {
        setFormError(AuthMessages.invalidCredentials);
        fieldOf(form, 'password')?.select();
      } else {
        setFormError(errorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === 'login' ? 'ログイン' : '新規登録';
  const Forward = ActionIcons.forward;

  return (
    <div className={styles.theme}>
      <AppLayout showTabBar={false} site={false} wide>
        {/* （v28、K79）戻るボタン（履歴で戻る。履歴がなければ S-01） */}
        <PageHeader title={title} />
        <main className={styles.main}>
          {/* （v29、K80）上：写真の帯に、のれん棒からさげた3枚ののれんと、両わきの提灯 */}
          <div className={styles.stage}>
            <PhotoBand />
            <GoldFlakes />
            <div className={styles.stageInner}>
              <p className={styles.srOnly}>旅ノート金沢</p>
              <div className={styles.noren} aria-hidden="true">
                <span className={styles.rod} />
                <span className={styles.panel}>
                  <UmebachiArt className={styles.crest} />
                </span>
                <span className={styles.panel}>
                  <span className={styles.norenTitle}>旅ノート</span>
                </span>
                <span className={styles.panel}>
                  <span className={styles.norenSub}>金沢</span>
                  <span className={styles.seal}>旅</span>
                </span>
              </div>
              <span className={`${styles.lantern} ${styles.lanternLeft}`} aria-hidden="true">
                <LanternArt />
                <span className={styles.lanternChar}>茶</span>
              </span>
              <span className={`${styles.lantern} ${styles.lanternRight}`} aria-hidden="true">
                <LanternArt />
                <span className={styles.lanternChar}>旅</span>
              </span>
              <p className={styles.lead}>
                {LEAD_LINES.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </p>
            </div>
          </div>
          {/* 下：和紙の地。さかいに青海波の帯、その上におちゃねこが座って話しかける（K73） */}
          <div className={styles.ground}>
            <span className={styles.wave} aria-hidden="true" />
            <div className={styles.inner}>
              <div className={styles.greet}>
                <p className={styles.bubble}>{Ochaneko.loginGreeting}</p>
                <figure className={styles.mascot}>
                  <figcaption className={styles.mascotCaption}>
                    <span className={styles.mascotName}>{Ochaneko.name}</span>
                    <span className={styles.mascotRole}>{Ochaneko.role}</span>
                  </figcaption>
                  <span className={styles.mascotSeat}>
                    <MascotSprite />
                    <MatchaBowlArt className={styles.bowl} />
                  </span>
                </figure>
              </div>
              {/* 入力は白い紙の箱。四隅に金の角飾り。共通部品はそのまま使い、色だけ箱の中で変える（7.7） */}
              <div
                ref={cardRef}
                className={`${styles.card} ${failed === 0 ? '' : failed % 2 === 0 ? styles.shakeA : styles.shakeB}`}
              >
                <SegmentedControl
                  options={MODES}
                  value={mode}
                  onChange={changeMode}
                  label="ログインか新規登録か"
                />
                {/* 切り替えても入力欄は出し直さない。入力した内容とカーソルを残し、表示名の欄だけを開閉する */}
                <form className={styles.form} onSubmit={submit} noValidate>
                  <div
                    className={`${styles.nameSlot} ${mode === 'signup' ? styles.nameOpen : ''}`}
                    inert={mode !== 'signup'}
                  >
                    <div className={styles.nameInner}>
                      <TextField
                        label="表示名"
                        value={displayName}
                        onChange={(e) => edit('displayName', setDisplayName)(e.target.value)}
                        error={errors.displayName}
                        hint="20文字以内。プランに「〇〇さんのプラン」と表示されます"
                        autoComplete="nickname"
                        maxLength={40}
                        name="displayName"
                        enterKeyHint="next"
                        onKeyDown={nextOnEnter('email')}
                      />
                    </div>
                  </div>
                  <TextField
                    label="メールアドレス"
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => edit('email', setEmail)(e.target.value)}
                    error={errors.email}
                    autoComplete="email"
                    name="email"
                    enterKeyHint="next"
                    onKeyDown={nextOnEnter('password')}
                  />
                  {/* パスワードは、右端の目のボタンで見せる・隠すを切り替えられる */}
                  <div className={styles.password}>
                    <TextField
                      label="パスワード"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => edit('password', setPassword)(e.target.value)}
                      error={errors.password}
                      hint={mode === 'signup' ? '8文字以上' : undefined}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      name="password"
                      enterKeyHint="go"
                      autoCapitalize="off"
                      spellCheck={false}
                    />
                    <IconButton
                      icon={showPassword ? ActionIcons.hidePassword : ActionIcons.showPassword}
                      label="パスワードを表示する"
                      aria-pressed={showPassword}
                      className={styles.reveal}
                      onClick={() => setShowPassword((v) => !v)}
                    />
                  </div>
                  {formError && (
                    <p className={styles.formError} role="alert">
                      {formError}
                    </p>
                  )}
                  <Button
                    type="submit"
                    fullWidth
                    loading={submitting}
                    icon={mode === 'login' ? ActionIcons.login : ActionIcons.signup}
                  >
                    {mode === 'login' ? 'ログイン' : '登録する'}
                  </Button>
                </form>
              </div>
              <MizuhikiArt className={styles.knot} />
              <p className={styles.notice}>{AuthMessages.forgotPassword}</p>
              {/* （v28、K79）ログインせずに見る：redirect がゲストの使える画面ならそこへ、そうでなければ S-01 */}
              <p className={styles.guest}>
                <Link to={guestRedirect(params.get('redirect'))} className={styles.guestLink}>
                  {GuestMessages.browseWithoutLogin}
                  <Forward size={18} aria-hidden="true" />
                </Link>
              </p>
              <div className={styles.credit}>
                <PhotoBackdropCredit />
              </div>
            </div>
          </div>
        </main>
        {tea && <TeaScene state={tea} onSkip={skipTea} />}
      </AppLayout>
    </div>
  );
}
