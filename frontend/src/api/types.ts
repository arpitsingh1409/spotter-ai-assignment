export type Level = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export interface Place { label: string; lat: number; lon: number }
export interface TripInput { origin: Place; destination: Place; depart_at: string; load_lb: number
  truck_lb: number }
export interface PlanRoute { id: string; distance_miles: number; duration_seconds: number; arrive_at: string
  geometry: [number, number][]; geometry_miles: number[] }
export interface Plan { plan_id: string; depart_at: string; origin_time_zone: string
  allowed_intervals: number[]; note: string | null; routes: PlanRoute[]; tomtom_credit: string
  empty_truck_lb: number; truck_weight_lb: number; truck_weight_capped: boolean }
export interface CheckpointRisk { mile: number; lat: number; lon: number; eta: string; wind_mph: number
  gust_mph: number; rain_in_hr: number; snow_in_hr: number; level: Level; reason: string }
export interface Stretch { from_mile: number; to_mile: number; level: Level }
export interface RouteRisk { id: string; checkpoints: CheckpointRisk[]; stretches: Stretch[]
  miles_by_level: Record<Level, number>; average_risk: number; rank: number }
export interface Risk { routes: RouteRisk[]; recommended_route_id: string; travel_advised: boolean; why: string }
export interface Heatmap { bounds: { west: number; south: number; east: number; north: number }
  cols: number; rows: number; cells: number[]; hours: string[]; frames: string[] }
