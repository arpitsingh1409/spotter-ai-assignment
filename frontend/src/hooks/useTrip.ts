import { useMutation } from '@tanstack/react-query'
import { createPlan } from '../api/client'
import type { Plan, TripInput } from '../api/types'

export function useTrip(): { submit(input: TripInput): void; plan?: Plan; planLoading: boolean; error: string | null } {
  // A new mutate() detaches the observer from the previous one, so a late answer for an old submit is ignored.
  const plan = useMutation({ mutationFn: createPlan })
  return {
    submit: plan.mutate,
    plan: plan.data,
    planLoading: plan.isPending,
    error: plan.error?.message ?? null,
  }
}
