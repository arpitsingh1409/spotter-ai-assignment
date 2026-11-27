import { useEffect, useRef } from 'react'
import { createMap } from '../map/createMap'

export default function MapView() {
  const container = useRef<HTMLDivElement>(null)

  // Empty deps: the map is created once and survives re-renders.
  useEffect(() => {
    const map = createMap(container.current!)
    return () => map.remove()
  }, [])

  return <div ref={container} className="h-full w-full" />
}
