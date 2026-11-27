import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// Vite bundles maplibre away from its worker file, so point it at the worker explicitly.
maplibregl.setWorkerUrl(workerUrl)

export function createMap(container: HTMLElement): maplibregl.Map {
  return new maplibregl.Map({
    container,
    style: 'https://tiles.openfreemap.org/styles/positron',
    center: [-98.5, 39.8],
    zoom: 3.6,
  })
}
