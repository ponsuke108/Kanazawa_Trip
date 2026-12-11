import { useQuery } from '@tanstack/react-query';
import { queryKeys, STALE_TIME } from '@/api/queryKeys';
import { getSpots } from '@/api/spots';
import { planCover, type PlanCover } from '@/lib/planCover';
import type { PlanSummary } from '@/types/models';

// （v34、K85）プランのカードの表紙。プランに写真があればそれ、なければスポットの写真（7.4）。
// スポットの一覧は地図と同じもので、1回読めば使い回す。プランに写真があるときは読まない
export function usePlanCover(plan: PlanSummary): PlanCover | null {
  const needSpots = plan.coverImageUrl === null && plan.spotNames.length > 0;
  const { data: spots } = useQuery({
    queryKey: queryKeys.spots,
    queryFn: getSpots,
    staleTime: STALE_TIME.never,
    enabled: needSpots,
  });
  if (plan.coverImageUrl) {
    return { spotName: plan.spotNames[0] ?? '', imageUrl: plan.coverImageUrl, credit: null };
  }
  return planCover(plan.spotNames, spots ?? []);
}
