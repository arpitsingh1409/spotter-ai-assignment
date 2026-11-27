import type { Map } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import type { Plan } from '../api/types'
import { createMap } from '../map/createMap'
import { fitToRoutes, showRoutes } from '../map/routes'

export default function MapView({ plan, selectedId }: { plan?: Plan; selectedId: string | null }) {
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

  useEffect(() => {
    if (map) showRoutes(map, plan, undefined, selectedId)
  }, [map, plan, selectedId])

  useEffect(() => {
    if (map && plan) fitToRoutes(map, plan)
  }, [map, plan])

  return <div ref={container} className="h-full w-full" />
}
