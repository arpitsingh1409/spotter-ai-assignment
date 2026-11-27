import type { Map } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import type { Plan, Risk } from '../api/types'
import { showCheckpoints } from '../map/checkpoints'
import { createMap } from '../map/createMap'
import { showLabels } from '../map/labels'
import { fitToRoutes, onRouteClick, showRoutes } from '../map/routes'

interface Props {
  plan?: Plan
  risk?: Risk
  selectedId: string | null
  onSelect(id: string): void
}

export default function MapView({ plan, risk, selectedId, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map | null>(null)

  // Empty deps: the map is created once and survives re-renders.
  useEffect(() => {
    const m = createMap(container.current!)
    m.on('load', () => setMap(m))
    return () => {
      setMap(null)
      m.remove()
    }
  }, [])

  // Order matters on the first run: the lines are made before the dots so the dots sit on top.
  useEffect(() => {
    if (map) showRoutes(map, plan, risk, selectedId)
  }, [map, plan, risk, selectedId])

  useEffect(() => {
    if (map) showCheckpoints(map, risk, selectedId, plan?.origin_time_zone ?? 'UTC')
  }, [map, risk, selectedId, plan?.origin_time_zone])

  useEffect(() => {
    if (map) showLabels(map, plan, risk, selectedId, onSelect)
  }, [map, plan, risk, selectedId, onSelect])

  useEffect(() => {
    if (!map) return
    const click = onRouteClick(map, onSelect)
    return () => click.unsubscribe()
  }, [map, onSelect])

  useEffect(() => {
    if (map && plan) fitToRoutes(map, plan)
  }, [map, plan])

  return <div ref={container} className="h-full w-full" />
}
