import Banner from './components/Banner'
import IntervalPicker from './components/IntervalPicker'
import Legend from './components/Legend'
import MapView from './components/MapView'
import RouteCards from './components/RouteCards'
import TripForm from './components/TripForm'
import { useTrip } from './hooks/useTrip'
import { LEVEL_COLOR } from './lib/colors'

export default function App() {
  const { submit, plan, planLoading, error, risk, riskLoading, interval, setInterval, selectedId, select } = useTrip()
  const shown = planLoading ? undefined : plan

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="z-10 flex shrink-0 flex-col gap-5 overflow-y-auto border-line bg-paper p-5 md:w-[380px] md:border-r">
        <h1 className="text-[17px] font-bold tracking-tight">Weather-aware truck routing</h1>
        <TripForm loading={planLoading} onSubmit={submit} />
        <div aria-live="polite" className="space-y-3">
          {error && !planLoading && <Banner message={error} />}
          {planLoading && <p className="text-[14px] text-muted">Finding three truck routes. This takes a few seconds.</p>}
          {shown && (
            <>
              <IntervalPicker value={interval} allowed={shown.allowed_intervals} onChange={setInterval} />
              {riskLoading && <p className="text-[14px] text-muted">Checking the weather along each route.</p>}
              {risk && !risk.travel_advised && (
                <Banner message="Travel not advised at this departure time" color={LEVEL_COLOR.no_travel} />
              )}
              <RouteCards plan={shown} risk={risk} selectedId={selectedId} onSelect={select} />
            </>
          )}
          {!plan && !planLoading && !error && (
            <p className="text-[14px] text-muted">
              Enter where you start and where you are going to compare three truck routes by the weather along them.
            </p>
          )}
        </div>
      </aside>
      <main className="relative min-h-[60vh] flex-1 md:min-h-0">
        <MapView plan={shown} risk={shown && risk} selectedId={selectedId} onSelect={select} />
        <div className="pointer-events-none absolute right-3 bottom-8 max-w-[calc(100%-1.5rem)]">
          <div className="pointer-events-auto">
            <Legend />
          </div>
        </div>
      </main>
    </div>
  )
}
