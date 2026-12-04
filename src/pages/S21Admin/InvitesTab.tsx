import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getShopInvites, issueShopInvite, revokeShopInvite } from '@/api/admin';
import { isApiError } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { BottomSheet } from '@/components/common/BottomSheet';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DropdownMenu } from '@/components/common/DropdownMenu';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { PlanCardSkeletonList } from '@/components/common/PlanCardSkeleton';
import { useToast } from '@/components/common/useToast';
import { PlaceSearch } from '@/components/map/PlaceSearch';
import { AdminMessages, Messages } from '@/constants/messages';
import { useResolveSpot } from '@/hooks/useResolveSpot';
import { errorMessage } from '@/lib/errorMessage';
import { formatDate } from '@/lib/format';
import { ActionIcons, ShopIcons, StateIcons } from '@/lib/icons';
import type { ShopInvite, SpotOrCandidate } from '@/types/models';
import styles from './AdminPage.module.css';

type Issued = { code: string; expiresAt: string; spotName: string };

function nameOf(result: SpotOrCandidate): string {
  return result.kind === 'spot' ? result.spot.name : result.candidate.name;
}

// （v28、K78）S-21「申請コード」：発行と一覧（BR-26）。発行・取り消しは RPC が admin_actions に記録する
export function InvitesTab({ onChanged }: { onChanged: () => Promise<unknown> }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const resolveSpot = useResolveSpot();
  const invites = useQuery({ queryKey: queryKeys.admin.invites, queryFn: getShopInvites });
  const [searchOpen, setSearchOpen] = useState(false);
  const [target, setTarget] = useState<SpotOrCandidate | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [revoking, setRevoking] = useState<ShopInvite | null>(null);

  const issue = useMutation({
    mutationFn: async (result: SpotOrCandidate) => {
      // まだないスポットはここで登録する（BR-20）
      const { spotId } = await resolveSpot.mutateAsync(result);
      return issueShopInvite(spotId);
    },
    onSuccess: async (data, result) => {
      setTarget(null);
      setIssued({ ...data, spotName: nameOf(result) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.admin.invites });
    },
    onError: (err) => {
      setTarget(null);
      // 1つのスポットにお店は1つ（BR-26）
      const message =
        isApiError(err) && err.code === 'LIMIT_REACHED'
          ? AdminMessages.inviteSpotTaken
          : errorMessage(err);
      toast.show({ type: 'error', message });
    },
  });

  const revoke = useMutation({
    mutationFn: (invite: ShopInvite) => revokeShopInvite(invite.id),
    onSuccess: async () => {
      setRevoking(null);
      toast.show({ type: 'success', message: AdminMessages.inviteRevoked });
      await onChanged();
    },
    onError: (err) => {
      setRevoking(null);
      toast.show({ type: 'error', message: errorMessage(err) });
    },
  });

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.show({ type: 'success', message: AdminMessages.inviteCopied });
    } catch {
      toast.show({ type: 'error', message: Messages.unknown });
    }
  };

  return (
    <>
      <Button icon={ShopIcons.invite} fullWidth onClick={() => setSearchOpen(true)}>
        申請コードを発行する
      </Button>

      {invites.isPending ? (
        <PlanCardSkeletonList count={3} />
      ) : invites.isError ? (
        <ErrorState message={errorMessage(invites.error)} onRetry={() => invites.refetch()} />
      ) : invites.data.length === 0 ? (
        <EmptyState icon={StateIcons.empty} title={AdminMessages.noInvites} />
      ) : (
        // コードそのものは一覧に出さない（データベースにもハッシュしかない）
        <ul className={styles.list}>
          {invites.data.map((invite) => (
            <li key={invite.id} className={styles.row}>
              <span className={styles.badge}>
                <ShopIcons.invite size={16} aria-hidden="true" />
              </span>
              <span className={styles.rowBody}>
                <span className={styles.rowTitle}>{invite.spot.name}</span>
                <span className={styles.rowSub}>
                  発行 {formatDate(invite.createdAt)}・期限 {formatDate(invite.expiresAt)}
                </span>
              </span>
              <span
                className={`${styles.status} ${invite.status === 'unused' ? styles.pending : ''}`}
              >
                {AdminMessages.inviteStatus[invite.status]}
                {invite.status === 'used' && invite.usedByName ? `（${invite.usedByName}）` : ''}
              </span>
              {invite.status === 'unused' && (
                <DropdownMenu
                  label={`${invite.spot.name}の申請コードの操作`}
                  items={[
                    {
                      label: '取り消す',
                      icon: ActionIcons.delete,
                      danger: true,
                      onSelect: () => setRevoking(invite),
                    },
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <PlaceSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={(result) => {
          setSearchOpen(false);
          setTarget(result);
        }}
      />
      <ConfirmDialog
        open={target !== null}
        title="申請コードを発行する"
        message={target ? AdminMessages.inviteIssueConfirm(nameOf(target)) : ''}
        confirmLabel="発行する"
        loading={issue.isPending}
        onConfirm={() => target && issue.mutate(target)}
        onCancel={() => setTarget(null)}
      />
      <ConfirmDialog
        open={revoking !== null}
        title="申請コードを取り消す"
        message={AdminMessages.inviteRevokeConfirm}
        confirmLabel="取り消す"
        danger
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking)}
        onCancel={() => setRevoking(null)}
      />
      {issued && (
        <BottomSheet open title="申請コード" onClose={() => setIssued(null)}>
          <div className={styles.dialog}>
            <p className={styles.dialogMessage}>{issued.spotName}</p>
            <p
              className={styles.inviteCode}
              aria-label={`申請コード ${issued.code.split('').join(' ')}`}
            >
              {issued.code}
            </p>
            <p className={styles.rowSub}>期限 {formatDate(issued.expiresAt)}</p>
            <p className={styles.dialogMessage} role="note">
              {AdminMessages.inviteShowOnce}
            </p>
            <div className={styles.dialogButtons}>
              <Button variant="secondary" onClick={() => setIssued(null)}>
                閉じる
              </Button>
              <Button icon={ActionIcons.copy} onClick={() => void copy(issued.code)}>
                コピー
              </Button>
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
