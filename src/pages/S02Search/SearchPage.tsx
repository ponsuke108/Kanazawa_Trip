import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { getRanking } from '@/api/plans';
import { queryKeys, STALE_TIME } from '@/api/queryKeys';
import { getTags } from '@/api/tags';
import { AppLayout } from '@/components/common/AppLayout';
import { BottomActionBar } from '@/components/common/BottomActionBar';
import { Button } from '@/components/common/Button';
import { ErrorState } from '@/components/common/ErrorState';
import { FullScreenLoading } from '@/components/common/FullScreenLoading';
import { PageHeader } from '@/components/common/PageHeader';
import { PlanCard } from '@/components/common/PlanCard';
import { PlanCardSkeletonList } from '@/components/common/PlanCardSkeleton';
import { TagSelector } from '@/components/common/TagSelector';
import { errorMessage } from '@/lib/errorMessage';
import { ActionIcons } from '@/lib/icons';
import { parseTagIds, tagsQuery } from '@/lib/tagParams';
import styles from './SearchPage.module.css';

const POPULAR = 3; // （v26、I-48）タグの下に出す、いいねの多いプランの数

// S-02 検索条件（6.4、F-01）。（v26）タグの下に人気のプラン。PC は「この条件で探す」をタグのすぐ下に置く
export function SearchPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const selected = parseTagIds(params.get('tags'));
  const tags = useQuery({
    queryKey: queryKeys.tags,
    queryFn: getTags,
    staleTime: STALE_TIME.never,
  });
  const popular = useQuery({
    queryKey: queryKeys.plans.ranking('overall', POPULAR),
    queryFn: () => getRanking({ type: 'overall', limit: POPULAR }),
  });
  const search = () => navigate(`/search/results${tagsQuery(selected)}`);
  const searchLabel = `この条件で探す${selected.length > 0 ? `（${selected.length}件選択中）` : ''}`;

  // 選択状態は URL の tags に持つ（S-03 の「条件を変える」から戻ったときに復元するため）
  const setSelected = (ids: number[]) => {
    const p = new URLSearchParams(params);
    if (ids.length > 0) p.set('tags', ids.join(','));
    else p.delete('tags');
    setParams(p, { replace: true });
  };

  return (
    <AppLayout showTabBar bottomBar>
      <PageHeader title="プランを探す" showSiteName />
      <main className={styles.main}>
        {tags.isPending ? (
          <FullScreenLoading />
        ) : tags.isError ? (
          <ErrorState message={errorMessage(tags.error)} onRetry={() => tags.refetch()} />
        ) : (
          <div className={styles.columns}>
            <section className={styles.picker} aria-label="タグを選ぶ">
              <div className={styles.lead}>
                <p>気になるタグを選んでください。どれか1つでも合うプランが見つかります。</p>
                {selected.length > 0 && (
                  <Button variant="ghost" onClick={() => setSelected([])}>
                    選択をクリア
                  </Button>
                )}
              </div>
              <TagSelector tags={tags.data} selectedIds={selected} onChange={setSelected} />
              {/* PC はタグのすぐ下にボタンを置く（下に固定しない） */}
              <div className={styles.inlineSearch}>
                <Button icon={ActionIcons.search} fullWidth onClick={search}>
                  {searchLabel}
                </Button>
              </div>
            </section>

            {/* （v26、I-48）人気のプラン：いいねの多い順に3つ */}
            <section className={styles.popular} aria-labelledby="search-popular">
              <div className={styles.popularHead}>
                <h2 id="search-popular" className={styles.popularTitle}>
                  人気のプラン
                </h2>
                <Link to="/ranking" className={styles.popularMore}>
                  ランキングを見る
                </Link>
              </div>
              {popular.isPending ? (
                <PlanCardSkeletonList count={POPULAR} />
              ) : popular.isError || popular.data.length === 0 ? null : (
                <ol className={styles.popularList}>
                  {popular.data.map((plan, i) => (
                    <li key={plan.id}>
                      <PlanCard plan={plan} rank={i + 1} />
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </main>
      {/* スマホ・タブレットは下に固定 */}
      <div className={styles.phoneSearch}>
        <BottomActionBar aboveTabBar>
          <Button icon={ActionIcons.search} onClick={search}>
            {searchLabel}
          </Button>
        </BottomActionBar>
      </div>
    </AppLayout>
  );
}
