import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { MAP_STYLE, type Theme } from '../lib/theme'

// Vite bundles maplibre away from its worker file, so point it at the worker explicitly.
maplibregl.setWorkerUrl(workerUrl)

export function createMap(container: HTMLElement, theme: Theme): maplibregl.Map {
  return new maplibregl.Map({
    container,
    style: MAP_STYLE[theme],
    center: [-98.5, 39.8],
    zoom: 3.6,
  })
}
