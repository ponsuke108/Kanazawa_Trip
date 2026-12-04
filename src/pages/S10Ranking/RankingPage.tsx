import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { getRanking } from '@/api/plans';
import { getTags } from '@/api/tags';
import { queryKeys, STALE_TIME } from '@/api/queryKeys';
import { AppLayout } from '@/components/common/AppLayout';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { PlanCard } from '@/components/common/PlanCard';
import { PlanCardSkeletonList } from '@/components/common/PlanCardSkeleton';
import { TagChip } from '@/components/common/TagChip';
import { UiMessages } from '@/constants/messages';
import { errorMessage } from '@/lib/errorMessage';
import { StateIcons } from '@/lib/icons';
import {
  currentSeason,
  parseRankingChoice,
  RANKING_MAX,
  RANKING_PAGE,
  rankingKey,
  rankingParams,
  SEASON_LABELS,
  SEASON_MONTHS,
  SEASONS,
  type RankingChoice,
} from '@/lib/ranking';
import type { Tag } from '@/types/models';
import styles from './RankingPage.module.css';

// 季節の月を「3〜5月」「12〜2月」のように書く
function monthsLabel(months: number[]): string {
  return `${months[0]}〜${months[months.length - 1]}月`;
}

// 一覧の上に出す説明
function leadOf(choice: RankingChoice, tags: Tag[]): string | null {
  if (choice.type === 'minor') return UiMessages.minorRankingLead;
  if (choice.type === 'season') {
    const label = SEASON_LABELS[choice.season];
    return `${label}（${monthsLabel(SEASON_MONTHS[choice.season])}）に付いたいいねが多い順です`;
  }
  if (choice.type === 'tag') {
    const tag = tags.find((t) => t.id === choice.tagId);
    return tag ? `「${tag.name}」のタグが付いたプランのランキングです` : null;
  }
  return null;
}

// S-10 ランキング（6.4、F-21、F-22、F-23、BR-11）。
// （v25、K76）総合・定番以外・季節（春夏秋冬）・タグから1つを選ぶ。20件ずつ、「もっと見る」で100件まで
export function RankingPage() {
  const [params, setParams] = useSearchParams();
  const choice = parseRankingChoice(params);
  const key = rankingKey(choice);
  const [limit, setLimit] = useState({ key, value: RANKING_PAGE });
  // 選び方を変えたら20件に戻す
  const shown = limit.key === key ? limit.value : RANKING_PAGE;

  const tags = useQuery({
    queryKey: queryKeys.tags,
    queryFn: getTags,
    staleTime: STALE_TIME.never,
  });
  const ranking = useQuery({
    queryKey: queryKeys.plans.ranking(key, shown),
    queryFn: () => getRanking({ type: choice, limit: shown }),
    // 「もっと見る」のあいだ、今の一覧を出したままにする（同じ選び方のときだけ）
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === key ? prev : undefined),
  });

  const now = currentSeason();
  const select = (next: RankingChoice) => setParams(rankingParams(next), { replace: true });
  const isOn = (c: RankingChoice) => rankingKey(c) === key;
  const lead = leadOf(choice, tags.data ?? []);
  const themeTags = (tags.data ?? []).filter((t) => t.group === 'theme');
  const weatherTags = (tags.data ?? []).filter((t) => t.group === 'weather');
  const items = ranking.data ?? [];
  const canMore = items.length === shown && shown < RANKING_MAX;
  const loadingMore = ranking.isFetching && ranking.isPlaceholderData;

  const basic: Array<{ choice: RankingChoice; label: string }> = [
    { choice: { type: 'overall' }, label: '総合' },
    { choice: { type: 'minor' }, label: '定番以外' },
  ];

  return (
    <AppLayout showTabBar>
      <PageHeader title="ランキング" showSiteName />
      <main className={styles.main}>
        {/* 4つのまとまりから、どれか1つを選ぶ */}
        <div className={styles.picker} role="group" aria-label="ランキングの種類">
          <div className={styles.row}>
            <span className={styles.rowLabel}>基本</span>
            <div className={styles.chips}>
              {basic.map((b) => (
                <button
                  key={b.label}
                  type="button"
                  className={`${styles.chip} ${isOn(b.choice) ? styles.on : ''}`}
                  aria-pressed={isOn(b.choice)}
                  onClick={() => select(b.choice)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.row}>
            <span className={styles.rowLabel}>季節</span>
            <div className={styles.chips}>
              {SEASONS.map((s) => {
                const c: RankingChoice = { type: 'season', season: s };
                return (
                  <button
                    key={s}
                    type="button"
                    className={`${styles.chip} ${isOn(c) ? styles.on : ''}`}
                    aria-pressed={isOn(c)}
                    onClick={() => select(c)}
                  >
                    {SEASON_LABELS[s]}
                    {s === now && <span className={styles.now}>いま</span>}
                  </button>
                );
              })}
            </div>
          </div>
          {themeTags.length > 0 && (
            <div className={styles.row}>
              <span className={styles.rowLabel}>テーマ</span>
              <div className={styles.chips}>
                {themeTags.map((t) => (
                  <TagChip
                    key={t.id}
                    tag={t}
                    selected={isOn({ type: 'tag', tagId: t.id })}
                    onToggle={() => select({ type: 'tag', tagId: t.id })}
                  />
                ))}
              </div>
            </div>
          )}
          {weatherTags.length > 0 && (
            <div className={styles.row}>
              <span className={styles.rowLabel}>天気</span>
              <div className={styles.chips}>
                {weatherTags.map((t) => (
                  <TagChip
                    key={t.id}
                    tag={t}
                    selected={isOn({ type: 'tag', tagId: t.id })}
                    onToggle={() => select({ type: 'tag', tagId: t.id })}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {lead && <p className={styles.lead}>{lead}</p>}
        {ranking.isPending ? (
          <PlanCardSkeletonList count={5} />
        ) : ranking.isError && !ranking.isPlaceholderData ? (
          <ErrorState message={errorMessage(ranking.error)} onRetry={() => ranking.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={StateIcons.trophy}
            title={choice.type === 'season' ? UiMessages.noSeasonRanking : UiMessages.noRanking}
          />
        ) : (
          <>
            <ol className={styles.list} data-stagger>
              {items.map((plan, i) => (
                <li key={plan.id}>
                  <PlanCard plan={plan} rank={i + 1} />
                </li>
              ))}
            </ol>
            {canMore && (
              <Button
                variant="secondary"
                fullWidth
                className={styles.more}
                loading={loadingMore}
                onClick={() =>
                  setLimit({ key, value: Math.min(shown + RANKING_PAGE, RANKING_MAX) })
                }
              >
                もっと見る
              </Button>
            )}
          </>
        )}
      </main>
    </AppLayout>
  );
}
