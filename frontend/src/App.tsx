import { useState } from 'react'
import Banner from './components/Banner'
import MapView from './components/MapView'
import RouteCards from './components/RouteCards'
import TripForm from './components/TripForm'
import { useTrip } from './hooks/useTrip'

export default function App() {
  const { submit, plan, planLoading, error } = useTrip()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="z-10 flex shrink-0 flex-col gap-5 overflow-y-auto border-line bg-paper p-5 md:w-[380px] md:border-r">
        <h1 className="text-[17px] font-bold tracking-tight">Weather-aware truck routing</h1>
        <TripForm
          loading={planLoading}
          onSubmit={(input) => {
            setSelectedId(null)
            submit(input)
          }}
        />
        <div aria-live="polite" className="space-y-3">
          {error && !planLoading && <Banner message={error} />}
          {planLoading && <p className="text-[14px] text-muted">Finding three truck routes. This takes a few seconds.</p>}
          {plan && !planLoading && <RouteCards plan={plan} selectedId={selectedId} onSelect={setSelectedId} />}
          {!plan && !planLoading && !error && (
            <p className="text-[14px] text-muted">
              Enter where you start and where you are going to compare three truck routes by the weather along them.
            </p>
          )}
        </div>
      </aside>
      <main className="relative min-h-[60vh] flex-1 md:min-h-0">
        <MapView plan={planLoading ? undefined : plan} selectedId={selectedId} />
      </main>
    </div>
  )
}
