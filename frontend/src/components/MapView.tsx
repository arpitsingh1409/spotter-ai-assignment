import type { Map } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import type { Heatmap, Plan, Risk } from '../api/types'
import { MAP_STYLE, type Theme } from '../lib/theme'
import { showCheckpoints } from '../map/checkpoints'
import { createMap } from '../map/createMap'
import { showHeatmap } from '../map/heatmap'
import { showLabels } from '../map/labels'
import { fitToRoutes, onRouteClick, showRoutes } from '../map/routes'
import { showTrucks } from '../map/trucks'

interface Props {
  plan?: Plan
  risk?: Risk
  heatmap?: Heatmap
  hour: number
  selectedId: string | null
  onSelect(id: string): void
  theme: Theme
}

export default function MapView({ plan, risk, heatmap, hour, selectedId, onSelect, theme }: Props) {
  const container = useRef<HTMLDivElement>(null)
  // The map object itself, and the theme of the style it shows.
  const instance = useRef<Map | null>(null)
  const styled = useRef<Theme>(theme)
  // What the drawing effects draw on: the map and the theme of its loaded style, set on `load` and `style.load` only,
  // so nothing draws on a style that is still loading. Null until then.
  const [drawOn, setDrawOn] = useState<{ map: Map; theme: Theme } | null>(null)

  // Empty deps: the map is created once and survives re-renders.
  useEffect(() => {
    const m = createMap(container.current!, styled.current)
    instance.current = m
    m.on('load', () => setDrawOn({ map: m, theme: styled.current }))
    return () => {
      setDrawOn(null)
      instance.current = null
      m.remove()
    }
  }, [])

  // A new style removes every source and layer the app added. Take the map away while the style loads, then hand it
  // back on `style.load`: every drawing effect below depends on `drawOn`, so they all run again and redraw from the
  // data already held, with no request to the server.
  useEffect(() => {
    const m = instance.current
    if (!m || styled.current === theme) return
    styled.current = theme
    setDrawOn(null)
    const back = () => setDrawOn({ map: m, theme })
    m.once('style.load', back)
    m.setStyle(MAP_STYLE[theme], { diff: false }) // a diff would keep the old style object and fire no style.load
    return () => {
      m.off('style.load', back)
    }
  }, [theme])

  // Order matters on every (re)draw: the lines are made before the dots so the dots sit on top.
  useEffect(() => {
    if (drawOn) showRoutes(drawOn.map, plan, risk, selectedId, drawOn.theme)
  }, [drawOn, plan, risk, selectedId])

  useEffect(() => {
    if (drawOn) showCheckpoints(drawOn.map, risk, selectedId, plan?.origin_time_zone ?? 'UTC', drawOn.theme)
  }, [drawOn, risk, selectedId, plan?.origin_time_zone])

  // The picture tucks itself under the route lines; the trucks sit on top of the dots.
  useEffect(() => {
    if (drawOn) showHeatmap(drawOn.map, heatmap, hour, drawOn.theme)
  }, [drawOn, heatmap, hour])

  const timeMs = heatmap ? Date.parse(heatmap.hours[hour]) : null
  useEffect(() => {
    if (drawOn) showTrucks(drawOn.map, plan, risk, timeMs, drawOn.theme)
  }, [drawOn, plan, risk, timeMs])

  useEffect(() => {
    if (drawOn) showLabels(drawOn.map, plan, risk, selectedId, onSelect, drawOn.theme)
  }, [drawOn, plan, risk, selectedId, onSelect])

  // Unsubscribed when the map is taken away for a new style and subscribed again when it is back: always exactly one.
  useEffect(() => {
    if (!drawOn) return
    const click = onRouteClick(drawOn.map, onSelect)
    return () => click.unsubscribe()
  }, [drawOn, onSelect])

  // Fit once per plan, so a theme change keeps the view the person has panned to.
  const fitted = useRef<Plan | undefined>(undefined)
  useEffect(() => {
    if (drawOn && plan && fitted.current !== plan) {
      fitted.current = plan
      fitToRoutes(drawOn.map, plan)
    }
  }, [drawOn, plan])

  return <div ref={container} className="h-full w-full" />
}
