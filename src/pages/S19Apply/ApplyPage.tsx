import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { checkShopInvite, getMyApplication, submitApplication } from '@/api/shops';
import { AppLayout } from '@/components/common/AppLayout';
import { BottomActionBar } from '@/components/common/BottomActionBar';
import { Button } from '@/components/common/Button';
import { CampaignForm } from '@/components/common/CampaignForm';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FullScreenLoading } from '@/components/common/FullScreenLoading';
import { PageHeader } from '@/components/common/PageHeader';
import { TextAreaField } from '@/components/common/TextAreaField';
import { TextField } from '@/components/common/TextField';
import { useToast } from '@/components/common/useToast';
import { ShopMessages } from '@/constants/messages';
import { campaignIssues, emptyCampaignInput, todayJst } from '@/lib/campaign';
import { errorMessage } from '@/lib/errorMessage';
import { ActionIcons, ShopIcons } from '@/lib/icons';
import type { CampaignInput, ShopApplication } from '@/types/models';
import styles from './ApplyPage.module.css';

const LIMITS = { shopName: 30, introduction: 300, contactName: 30, contactPhone: 20 };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9-]{1,20}$/;
const INVITE_LENGTH = 8;

// 申請コードは大文字・小文字、空白、ハイフンを気にしない（データベースと同じ。BR-26）
function normalizeInvite(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '');
}

function len(s: string): number {
  return Array.from(s.trim()).length;
}

// S-19 お店の申請（6.6、F-61、BR-26）。一般の利用者だけ（RequireRole user）
export function ApplyPage() {
  const mine = useQuery({ queryKey: queryKeys.applications.mine, queryFn: getMyApplication });
  return (
    <AppLayout showTabBar={false} bottomBar={mine.data?.status !== 'pending'}>
      <PageHeader title="お店として申請する" />
      {mine.isPending ? (
        <FullScreenLoading />
      ) : mine.isError ? (
        <main className={styles.main}>
          <ErrorState message={errorMessage(mine.error)} onRetry={() => mine.refetch()} />
        </main>
      ) : mine.data?.status === 'pending' ? (
        // 審査中の申請があるときは、入力欄を出さない
        <main className={styles.main}>
          <EmptyState icon={ShopIcons.shop} title={ShopMessages.pending} />
          <p className={styles.lead}>{ShopMessages.pendingLead}</p>
          <p className={styles.lead}>
            申請したお店：{mine.data.shopName}（{mine.data.spot.name}）
          </p>
        </main>
      ) : (
        // 却下されたあとは、前の内容を入れた状態から始める
        <ApplyForm previous={mine.data?.status === 'rejected' ? mine.data : null} />
      )}
    </AppLayout>
  );
}

function ApplyForm({ previous }: { previous: ShopApplication | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  // （v28、K78）スポットは申請コードで決まる。却下されたあとの申請し直しはコードが要らない（BR-26）
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [spot, setSpot] = useState<{ id: number; name: string } | null>(previous?.spot ?? null);
  // v28 より前に却下された申請はコードがないので、送ったときに INVITE_INVALID になったらコードを聞く
  const [needCode, setNeedCode] = useState(previous === null);
  const [shopName, setShopName] = useState(previous?.shopName ?? '');
  const [introduction, setIntroduction] = useState(previous?.introduction ?? '');
  const [contactName, setContactName] = useState(previous?.contactName ?? '');
  const [contactEmail, setContactEmail] = useState(previous?.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(previous?.contactPhone ?? '');
  const [withCampaign, setWithCampaign] = useState(previous?.campaignDraft != null);
  const [campaign, setCampaign] = useState<CampaignInput>(
    previous?.campaignDraft ?? emptyCampaignInput(todayJst()),
  );
  const [agreeRequest, setAgreeRequest] = useState(false);
  const [agreeImage, setAgreeImage] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [spotError, setSpotError] = useState<string | null>(null);

  // 申請コードを確かめる。使ったことにはしない
  const check = useMutation({
    mutationFn: () => checkShopInvite(normalizeInvite(code)),
    onSuccess: (result) => {
      setSpot({ id: result.spotId, name: result.spotName });
      setCodeError(null);
      setSpotError(null);
    },
    onError: (err) => setCodeError(errorMessage(err)),
  });
  const codeReady = normalizeInvite(code).length === INVITE_LENGTH;

  const errors = {
    shopName:
      len(shopName) < 1
        ? 'お店の名前を入れてください'
        : len(shopName) > LIMITS.shopName
          ? `お店の名前は${LIMITS.shopName}文字までです`
          : null,
    introduction:
      len(introduction) > LIMITS.introduction ? `紹介は${LIMITS.introduction}文字までです` : null,
    contactName:
      len(contactName) < 1
        ? '担当者の名前を入れてください'
        : len(contactName) > LIMITS.contactName
          ? `担当者の名前は${LIMITS.contactName}文字までです`
          : null,
    contactEmail: EMAIL.test(contactEmail.trim()) ? null : 'メールアドレスの形で入れてください',
    contactPhone: PHONE.test(contactPhone.trim())
      ? null
      : '電話番号は数字とハイフンで20文字までです',
  };
  const campaignOk = !withCampaign || Object.keys(campaignIssues(campaign)).length === 0;
  const canSubmit =
    spot !== null &&
    Object.values(errors).every((e) => e === null) &&
    campaignOk &&
    agreeRequest &&
    agreeImage;

  const submit = useMutation({
    mutationFn: () =>
      submitApplication({
        inviteCode: needCode ? normalizeInvite(code) : null,
        shopName: shopName.trim(),
        introduction: introduction.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        campaignDraft: withCampaign ? campaign : null,
      }),
    onSuccess: async () => {
      setConfirm(false);
      toast.show({ type: 'success', message: ShopMessages.applied });
      await queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
      navigate('/mypage');
    },
    onError: (err) => {
      setConfirm(false);
      // （v28）コードが使えなくなっていたら、コードの入力に戻す（入れた内容は残す）
      if (isApiError(err) && err.code === 'INVITE_INVALID') {
        setNeedCode(true);
        setSpot(null);
        setCodeError(ShopMessages.inviteInvalid);
        toast.show({ type: 'error', message: ShopMessages.inviteInvalid });
        return;
      }
      // 1つのスポットにお店は1つ。審査中の申請も1つ（BR-26）
      if (isApiError(err) && err.code === 'LIMIT_REACHED') {
        setSpotError(ShopMessages.spotTaken);
        toast.show({ type: 'error', message: ShopMessages.spotTaken });
        return;
      }
      toast.show({ type: 'error', message: errorMessage(err) });
    },
  });

  const Send = ActionIcons.publish;

  return (
    <>
      <main className={styles.main}>
        {previous && (
          <p className={styles.rejected} role="alert">
            {ShopMessages.rejected(previous.rejectReason)}
          </p>
        )}
        <p className={styles.lead}>{ShopMessages.applyLead}</p>

        {spot === null ? (
          // （v28、K78）最初は申請コードの欄だけ
          <section className={styles.section} aria-labelledby="apply-invite">
            <h2 id="apply-invite" className={styles.heading}>
              申請コード
            </h2>
            <form
              className={styles.inviteRow}
              onSubmit={(e) => {
                e.preventDefault();
                if (codeReady && !check.isPending) check.mutate();
              }}
            >
              <TextField
                label={ShopMessages.inviteLabel}
                value={code}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={20}
                className={styles.inviteField}
                error={codeError}
                onChange={(e) => {
                  setCode(e.target.value);
                  setCodeError(null);
                }}
              />
              <Button
                type="submit"
                variant="secondary"
                icon={ShopIcons.invite}
                disabled={!codeReady}
                loading={check.isPending}
              >
                {ShopMessages.inviteCheck}
              </Button>
            </form>
            <p className={styles.sub}>{ShopMessages.inviteHelp}</p>
          </section>
        ) : (
          <section className={styles.section} aria-labelledby="apply-spot">
            <h2 id="apply-spot" className={styles.heading}>
              お店のスポット
            </h2>
            {/* 申請コードで決まったスポット。選び直せない（v28） */}
            <div className={styles.spotRow}>
              <p className={styles.spotName}>{spot.name}</p>
            </div>
            {spotError && (
              <p className={styles.error} role="alert">
                {spotError}
              </p>
            )}
          </section>
        )}

        {spot !== null && (
          <>
            <section className={styles.section} aria-labelledby="apply-shop">
              <h2 id="apply-shop" className={styles.heading}>
                お店の情報
              </h2>
              <TextField
                label="お店の名前"
                value={shopName}
                counter={{ current: len(shopName), max: LIMITS.shopName }}
                error={shopName ? errors.shopName : null}
                onChange={(e) => setShopName(e.target.value)}
              />
              <TextAreaField
                label="お店の紹介（任意）"
                value={introduction}
                counter={{ current: len(introduction), max: LIMITS.introduction }}
                error={errors.introduction}
                onChange={(e) => setIntroduction(e.target.value)}
              />
            </section>

            <section className={styles.section} aria-labelledby="apply-contact">
              <h2 id="apply-contact" className={styles.heading}>
                担当者
              </h2>
              <p className={styles.sub}>{ShopMessages.contactNotice}</p>
              <TextField
                label="担当者の名前"
                value={contactName}
                autoComplete="name"
                counter={{ current: len(contactName), max: LIMITS.contactName }}
                error={contactName ? errors.contactName : null}
                onChange={(e) => setContactName(e.target.value)}
              />
              <TextField
                label="メールアドレス"
                type="email"
                autoComplete="email"
                value={contactEmail}
                error={contactEmail ? errors.contactEmail : null}
                onChange={(e) => setContactEmail(e.target.value)}
              />
              <TextField
                label="電話番号"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                value={contactPhone}
                placeholder="076-000-0000"
                error={contactPhone ? errors.contactPhone : null}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </section>

            <section className={styles.section} aria-labelledby="apply-campaign">
              <h2 id="apply-campaign" className={styles.heading}>
                最初のキャンペーン（任意）
              </h2>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={withCampaign}
                  onChange={(e) => setWithCampaign(e.target.checked)}
                />
                キャンペーンも一緒に申請する
              </label>
              {withCampaign && <CampaignForm value={campaign} onChange={setCampaign} />}
            </section>

            <section className={styles.section} aria-labelledby="apply-agree">
              <h2 id="apply-agree" className={styles.heading}>
                同意
              </h2>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={agreeRequest}
                  onChange={(e) => setAgreeRequest(e.target.checked)}
                />
                {ShopMessages.agreeNoRequest}
              </label>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={agreeImage}
                  onChange={(e) => setAgreeImage(e.target.checked)}
                />
                {ShopMessages.agreeImage}
              </label>
            </section>
          </>
        )}
      </main>

      {spot !== null && (
        <BottomActionBar>
          <Button icon={Send} disabled={!canSubmit} onClick={() => setConfirm(true)}>
            申請する
          </Button>
        </BottomActionBar>
      )}
      <ConfirmDialog
        open={confirm}
        title="申請する"
        message={ShopMessages.applyConfirm}
        confirmLabel="申請する"
        loading={submit.isPending}
        onConfirm={() => submit.mutate()}
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}
