import { useMutation, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, createPlan, getHeatmap, getRisk } from '../api/client'
import type { Heatmap, Plan, RankMode, Ranking, Risk, TripInput } from '../api/types'

function defaultInterval(plan?: Plan): number {
  if (!plan || plan.allowed_intervals.includes(25)) return 25
  return Math.max(...plan.allowed_intervals)
}

export function useTrip(): {
  submit(input: TripInput): void
  plan?: Plan
  planLoading: boolean
  error: string | null
  risk?: Risk
  riskLoading: boolean
  heatmap?: Heatmap
  heatmapLoading: boolean
  interval: number
  setInterval(n: number): void
  rankMode: RankMode
  setRankMode(mode: RankMode): void
  /** The ranking for the chosen mode, once the risk has arrived. */
  ranking?: Ranking
  selectedId: string | null
  select(id: string): void
} {
  // A new mutate() detaches the observer from the previous one, so a late answer for an old submit is ignored.
  const created = useMutation({ mutationFn: createPlan })
  // The same trip asked for again when the server has forgotten the plan; kept apart so the routes stay on screen.
  const renewed = useMutation({ mutationFn: createPlan })
  const plan = renewed.data ?? created.data
  const [chosen, setChosen] = useState<number | null>(null)
  const [rankMode, setRankMode] = useState<RankMode>('strict') // the brief's order unless the person switches
  // A pick holds for its plan across spacing changes; until there is one, the recommended route is selected.
  const [picked, setPicked] = useState<{ planId: string; id: string } | null>(null)
  const interval = plan && chosen !== null && plan.allowed_intervals.includes(chosen) ? chosen : defaultInterval(plan)

  const risk = useQuery({
    queryKey: ['risk', plan?.plan_id, interval],
    queryFn: () => getRisk(plan!.plan_id, interval),
    enabled: plan !== undefined,
    // Keep the last colours on screen while another spacing loads, but never carry them over to a new plan.
    placeholderData: (previous, query) => (query?.queryKey[1] === plan?.plan_id ? previous : undefined),
  })

  // Asked for at the same time as the risk; it does not depend on the spacing.
  const heatmap = useQuery({
    queryKey: ['heatmap', plan?.plan_id],
    queryFn: () => getHeatmap(plan!.plan_id),
    enabled: plan !== undefined,
  })

  const isGone = (e: Error | null) => e instanceof ApiError && e.status === 404
  const expired = isGone(risk.error) || isGone(heatmap.error)
  const renewing = expired && plan === created.data // only once per search: a renewed plan that expires shows the error
  const { isIdle: renewIdle, mutate: renew } = renewed
  useEffect(() => {
    if (renewing && renewIdle && created.variables) renew(created.variables)
  }, [renewing, renewIdle, renew, created.variables])

  const pickHolds = picked !== null && picked.planId === plan?.plan_id && plan.routes.some((r) => r.id === picked.id)
  const ranking = risk.data?.rankings[rankMode]
  const selectedId = pickHolds ? picked.id : (ranking?.order[0] ?? null)
  const planId = plan?.plan_id
  const select = useCallback(
    (id: string) => {
      if (planId) setPicked({ planId, id })
    },
    [planId],
  )

  return {
    submit(input) {
      renewed.reset()
      setChosen(null)
      setPicked(null)
      created.mutate(input)
    },
    plan,
    planLoading: created.isPending,
    error: created.error?.message ?? renewed.error?.message ?? (renewing ? null : (risk.error?.message ?? heatmap.error?.message ?? null)),
    risk: risk.data,
    riskLoading: risk.isFetching || renewed.isPending,
    heatmap: heatmap.data,
    heatmapLoading: heatmap.isFetching || renewed.isPending,
    interval,
    setInterval: setChosen,
    rankMode,
    setRankMode,
    ranking,
    selectedId,
    select,
  }
}
