import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { signOut } from '@/api/auth';
import { unlikePlan } from '@/api/likes';
import { deletePlan, getLikedPlans, getMyPlans, unpublishPlan } from '@/api/plans';
import { deleteSpotPost, getMySpotPosts } from '@/api/spotPosts';
import { queryKeys, STALE_TIME } from '@/api/queryKeys';
import { getTags } from '@/api/tags';
import { AppLayout } from '@/components/common/AppLayout';
import { Button } from '@/components/common/Button';
import { OchanekoSwitch } from '@/components/common/OchanekoSwitch';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DropdownMenu, type MenuItem } from '@/components/common/DropdownMenu';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { IconButton } from '@/components/common/IconButton';
import { PageHeader } from '@/components/common/PageHeader';
import { SegmentedControl } from '@/components/common/SegmentedControl';
import { useToast } from '@/components/common/useToast';
import { Messages, Toasts, UiMessages } from '@/constants/messages';
import { useAuth, useCurrentUser } from '@/hooks/useAuth';
import { errorMessage } from '@/lib/errorMessage';
import { ActionIcons, PostIcons, renderTagIcon, StateIcons } from '@/lib/icons';
import { tagsQuery } from '@/lib/tagParams';
import type { PlanSummary, SpotPost } from '@/types/models';
import { PlanTile } from './PlanTile';
import { PostTile } from './PostTile';
import { RoleEntry } from './RoleEntry';
import styles from './MyPage.module.css';

type Tab = 'mine' | 'liked' | 'posts';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'mine', label: '自分のプラン' },
  { value: 'liked', label: 'いいねしたプラン' },
  { value: 'posts', label: '自分の投稿' }, // v11
];

function toTab(v: string | null): Tab {
  return v === 'liked' || v === 'posts' ? v : 'mine';
}

// 時間に合わせたあいさつ
function greeting(hour: number): string {
  if (hour >= 5 && hour < 11) return 'おはようございます';
  if (hour >= 11 && hour < 17) return 'こんにちは';
  return 'こんばんは';
}

type Confirm =
  | { kind: 'unpublish' | 'delete'; plan: PlanSummary }
  | { kind: 'deletePost'; post: SpotPost }
  | null;

// S-11 マイページ（6.4、F-24、F-32、BR-09、BR-10）。見た目は 7.11
export function MyPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = toTab(params.get('tab'));
  const navigate = useNavigate();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<Confirm>(null);

  const mine = useQuery({
    queryKey: queryKeys.plans.mine,
    queryFn: getMyPlans,
    enabled: tab === 'mine',
  });
  const liked = useQuery({
    queryKey: queryKeys.plans.liked,
    queryFn: getLikedPlans,
    enabled: tab === 'liked',
  });
  const posts = useQuery({
    queryKey: queryKeys.posts.mine,
    queryFn: getMySpotPosts,
    enabled: tab === 'posts',
  });
  const tags = useQuery({
    queryKey: queryKeys.tags,
    queryFn: getTags,
    staleTime: STALE_TIME.never,
  });

  const invalidatePlans = () => queryClient.invalidateQueries({ queryKey: queryKeys.plans.all });
  const onError = (err: unknown) => toast.show({ type: 'error', message: errorMessage(err) });

  const unpublish = useMutation({
    mutationFn: (planId: string) => unpublishPlan(planId),
    onSuccess: async () => {
      setConfirm(null);
      toast.show({ type: 'success', message: Toasts.unpublished });
      await invalidatePlans();
    },
    onError,
  });

  const remove = useMutation({
    mutationFn: (planId: string) => deletePlan(planId),
    onSuccess: async () => {
      setConfirm(null);
      toast.show({ type: 'success', message: Toasts.deleted });
      await invalidatePlans();
    },
    onError,
  });

  // （v11）自分の投稿の削除（BR-21）
  const removePost = useMutation({
    mutationFn: (postId: string) => deleteSpotPost(postId),
    onSuccess: async () => {
      setConfirm(null);
      toast.show({ type: 'success', message: Toasts.deleted });
      await queryClient.invalidateQueries({ queryKey: queryKeys.posts.mine });
      await queryClient.invalidateQueries({ queryKey: queryKeys.spots });
    },
    onError,
  });

  const unlike = useMutation({
    mutationFn: (planId: string) => unlikePlan(planId),
    onSuccess: async (_data, planId) => {
      await invalidatePlans();
      await queryClient.invalidateQueries({ queryKey: queryKeys.likes.has(planId) });
    },
    onError,
  });

  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.clear();
      navigate('/login', { replace: true });
      setUser(null);
    },
    onError,
  });

  const menuFor = (plan: PlanSummary): MenuItem[] => {
    const items: MenuItem[] = [
      {
        label: '編集',
        icon: ActionIcons.edit,
        onSelect: () => navigate(`/plans/${plan.id}/edit?step=blocks`),
      },
    ];
    if (plan.status === 'published') {
      items.push({
        label: '非公開に戻す',
        icon: ActionIcons.unpublish,
        onSelect: () => setConfirm({ kind: 'unpublish', plan }),
      });
    }
    items.push({
      label: '削除',
      icon: ActionIcons.delete,
      danger: true,
      onSelect: () => setConfirm({ kind: 'delete', plan }),
    });
    return items;
  };

  const current = tab === 'posts' ? posts : tab === 'mine' ? mine : liked;
  const foodTag = tags.data?.find((t) => t.slug === 'food');
  // 自分のプランが0件：0件の表示が「プランを作る」を出す。同じボタンを2つ並べない（K75）
  const emptyMine = tab === 'mine' && mine.data?.length === 0;
  const Search = ActionIcons.search;
  const Create = ActionIcons.create;
  const initial = Array.from(user.displayName)[0] ?? '';
  // 下書きは編集画面へ、公開中は詳細へ（6.4 S-11）
  const hrefOf = (plan: PlanSummary) =>
    tab === 'mine' && plan.status === 'draft'
      ? `/plans/${plan.id}/edit?step=blocks`
      : `/plans/${plan.id}`;
  const actionOf = (plan: PlanSummary) =>
    tab === 'mine' ? (
      <DropdownMenu items={menuFor(plan)} />
    ) : (
      <IconButton
        icon={ActionIcons.like}
        label="いいねを取り消す"
        filled
        className={styles.liked}
        disabled={unlike.isPending}
        onClick={() => unlike.mutate(plan.id)}
      />
    );

  return (
    <div className={styles.theme}>
      <AppLayout showTabBar>
        <PageHeader
          title="マイページ"
          showSiteName
          right={
            <Button
              variant="ghost"
              icon={ActionIcons.logout}
              loading={logout.isPending}
              onClick={() => logout.mutate()}
            >
              ログアウト
            </Button>
          }
        />
        <main className={styles.main}>
          <section className={styles.profile} aria-labelledby="mypage-name">
            <span className={styles.avatar} aria-hidden="true">
              {initial}
            </span>
            <h1 id="mypage-name" className={styles.name}>
              {user.displayName}さん
            </h1>
            <span className={styles.bubble}>{greeting(new Date().getHours())}</span>
            {/* タブレットと PC の「プランを作る」。スマホは下の浮かぶボタン。どの幅でも1つだけ出す（K75） */}
            {!emptyMine && (
              <div className={styles.profileAction}>
                <Button icon={ActionIcons.create} onClick={() => navigate('/create')}>
                  プランを作る
                </Button>
              </div>
            )}
          </section>

          <div className={styles.links}>
            {/* （v11）お店・管理者の入口 */}
            <RoleEntry role={user.role} />

            <button type="button" className={styles.search} onClick={() => navigate('/search')}>
              <Search size={20} aria-hidden="true" />
              探す
            </button>
          </div>

          {/* 切り替えは共通部品（7.6 SegmentedControl）。見た目だけ MyPage.module.css で整える */}
          <div className={styles.tabs}>
            <SegmentedControl
              options={TABS}
              value={tab}
              onChange={(t) =>
                setParams(
                  (prev) => {
                    prev.set('tab', t);
                    return prev;
                  },
                  { replace: true },
                )
              }
              label="表示するもの"
            />
          </div>

          {current.isPending ? (
            <div className={styles.grid} aria-busy="true" aria-label="読み込み中">
              <span className={`${styles.skeleton} ${styles.wide}`} />
              <span className={styles.skeleton} />
              <span className={styles.skeleton} />
            </div>
          ) : current.isError ? (
            <div className={styles.glass}>
              <ErrorState message={errorMessage(current.error)} onRetry={() => current.refetch()} />
            </div>
          ) : current.data.length === 0 ? (
            // 6.4 S-11 の0件の表示（共通部品 EmptyState）を、すりガラスの箱に入れる
            <div className={styles.glass}>
              {tab === 'mine' ? (
                <EmptyState
                  icon={StateIcons.empty}
                  title={UiMessages.noPlans}
                  action={
                    <Button icon={ActionIcons.create} onClick={() => navigate('/create')}>
                      プランを作る
                    </Button>
                  }
                />
              ) : tab === 'liked' ? (
                <EmptyState
                  icon={StateIcons.heart}
                  title={UiMessages.noLikedPlans}
                  action={
                    <Button icon={ActionIcons.search} onClick={() => navigate('/search')}>
                      プランを探す
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={PostIcons.post}
                  title={UiMessages.noMyPosts}
                  action={
                    <Button icon={ActionIcons.search} onClick={() => navigate('/map')}>
                      地図でスポットを探す
                    </Button>
                  }
                />
              )}
            </div>
          ) : tab === 'posts' ? (
            <ol className={styles.grid} data-stagger>
              {posts.data?.map((post, i, all) => {
                const wide = i === 0 || (i === all.length - 1 && all.length % 2 === 0);
                return (
                  <li key={post.id} className={wide ? styles.wide : undefined}>
                    <PostTile
                      post={post}
                      size={wide ? 'large' : 'small'}
                      action={
                        <DropdownMenu
                          items={[
                            {
                              label: '編集',
                              icon: ActionIcons.edit,
                              onSelect: () => navigate(`/posts/${post.id}/edit`),
                            },
                            {
                              label: '削除',
                              icon: ActionIcons.delete,
                              danger: true,
                              onSelect: () => setConfirm({ kind: 'deletePost', post }),
                            },
                          ]}
                        />
                      }
                    />
                  </li>
                );
              })}
            </ol>
          ) : (
            <ol className={styles.grid} data-stagger>
              {(mine.data && tab === 'mine' ? mine.data : (liked.data ?? [])).map(
                (plan, i, all) => {
                  // 1枚目は大きく。残りが奇数のときは、最後の1枚も横いっぱいにする
                  const wide = i === 0 || (i === all.length - 1 && all.length % 2 === 0);
                  return (
                    <li key={plan.id} className={wide ? styles.wide : undefined}>
                      <PlanTile
                        plan={plan}
                        to={hrefOf(plan)}
                        size={wide ? 'large' : 'small'}
                        status={tab === 'mine'}
                        action={actionOf(plan)}
                      />
                    </li>
                  );
                },
              )}
            </ol>
          )}

          {/* （v31、K82）表示の設定：左下のおちゃねこを出す・出さない（7.10） */}
          <section className={styles.settings} aria-labelledby="mypage-settings">
            <h2 id="mypage-settings" className={styles.settingsTitle}>
              表示の設定
            </h2>
            <OchanekoSwitch />
          </section>
        </main>

        <div className={styles.floating}>
          {/* 自分のプランが0件のときは、0件の表示の中に「プランを作る」があるので、ここには出さない（K75） */}
          {!emptyMine && (
            <button type="button" className={styles.create} onClick={() => navigate('/create')}>
              <Create size={22} aria-hidden="true" />
              プランを作る
            </button>
          )}
          {foodTag && (
            <Link className={styles.sticker} to={`/search/results${tagsQuery([foodTag.id])}`}>
              {renderTagIcon('food', { size: 22, 'aria-hidden': true })}
              食べ歩き
            </Link>
          )}
        </div>
      </AppLayout>

      <ConfirmDialog
        open={confirm?.kind === 'unpublish'}
        title="非公開に戻す"
        message={Messages.unpublishConfirm}
        confirmLabel="非公開に戻す"
        loading={unpublish.isPending}
        onConfirm={() => confirm?.kind === 'unpublish' && unpublish.mutate(confirm.plan.id)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        title="削除"
        message={Messages.deleteConfirm}
        confirmLabel="削除する"
        danger
        loading={remove.isPending}
        onConfirm={() => confirm?.kind === 'delete' && remove.mutate(confirm.plan.id)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'deletePost'}
        title="削除"
        message={Messages.postDeleteConfirm}
        confirmLabel="削除する"
        danger
        loading={removePost.isPending}
        onConfirm={() => confirm?.kind === 'deletePost' && removePost.mutate(confirm.post.id)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
