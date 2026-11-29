import { useState } from 'react'
import Banner from './components/Banner'
import ForecastSlider from './components/ForecastSlider'
import IntervalPicker from './components/IntervalPicker'
import Legend from './components/Legend'
import MapView from './components/MapView'
import RankingPicker from './components/RankingPicker'
import RouteCards, { RouteCardsPlaceholder } from './components/RouteCards'
import ThemeSwitch from './components/ThemeSwitch'
import TripForm from './components/TripForm'
import { useTheme } from './hooks/useTheme'
import { useTrip } from './hooks/useTrip'
import { levelColor } from './lib/colors'

export default function App() {
  const trip = useTrip()
  const { submit, plan, planLoading, error, risk, riskLoading, heatmap, heatmapLoading } = trip
  const { interval, setInterval, rankMode, setRankMode, ranking, selectedId, select } = trip
  const { theme, toggle } = useTheme()
  const shown = planLoading ? undefined : plan
  const [hour, setHour] = useState(0) // hours after the departure hour

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="z-10 flex shrink-0 flex-col gap-6 overflow-y-auto border-line bg-paper p-5 md:w-[380px] md:border-r">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-title font-bold tracking-tight">Weather-aware truck routing</h1>
            <p className="mt-0.5 text-small text-muted">Three truck routes, ranked by the weather along them.</p>
          </div>
          <ThemeSwitch theme={theme} onToggle={toggle} />
        </header>
        <TripForm
          loading={planLoading}
          plan={shown}
          onSubmit={(input) => {
            setHour(0)
            submit(input)
          }}
        />
        <div aria-live="polite" className="space-y-4">
          {error && !planLoading && <Banner message={error} />}
          {planLoading && <p className="text-small text-muted">Finding three truck routes. This takes a few seconds.</p>}
          {planLoading && <RouteCardsPlaceholder />}
          {shown && (
            <>
              <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                <IntervalPicker value={interval} allowed={shown.allowed_intervals} onChange={setInterval} />
                <RankingPicker value={rankMode} onChange={setRankMode} />
              </div>
              {riskLoading && <p className="text-small text-muted">Checking the weather along each route.</p>}
              {risk && !risk.travel_advised && (
                <Banner message="Travel not advised at this departure time" color={levelColor('no_travel', theme)} />
              )}
              <RouteCards plan={shown} risk={risk} ranking={ranking} selectedId={selectedId} onSelect={select} theme={theme} />
            </>
          )}
        </div>
        <p className="mt-auto text-tiny text-muted">
          Routes by TomTom. Weather data by{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">
            Open-Meteo.com
          </a>
          . {plan?.tomtom_credit ?? '© TomTom'}
        </p>
      </aside>
      <main className="flex min-h-[60vh] flex-1 flex-col md:min-h-0">
        <div className="relative min-h-0 flex-1">
          <MapView
            plan={shown}
            risk={shown && risk}
            heatmap={shown && heatmap}
            hour={hour}
            selectedId={selectedId}
            onSelect={select}
            theme={theme}
          />
          {!plan && !planLoading && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3">
              <p className="max-w-sm rounded-md border border-line bg-card/95 px-4 py-3 text-center text-small text-ink shadow-sm">
                Enter where you start and where you are going to compare three truck routes by the weather along them.
              </p>
            </div>
          )}
          <div className="pointer-events-none absolute top-3 right-3 max-w-[calc(100%-1.5rem)]">
            <div className="pointer-events-auto">
              <Legend theme={theme} />
            </div>
          </div>
        </div>
        {shown && (
          <ForecastSlider
            heatmap={heatmap}
            loading={heatmapLoading}
            timeZone={shown.origin_time_zone}
            hour={hour}
            onChange={setHour}
          />
        )}
      </main>
    </div>
  )
}
