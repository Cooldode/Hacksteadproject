import { useState } from 'react'
// Map of the group (coarse locations only) using Leaflet + OpenStreetMap tiles.
// Loaded lazily so the landing page and resident screens don't pay for Leaflet.
// If the device is offline and tiles aren't cached, the caller shows the list instead.

import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip } from 'react-leaflet'
import { STATE_LABELS, type EscalationState } from '../lib/escalation'
import type { HouseholdModel } from '../lib/householdModel'
import type { Place } from '../lib/types'

const COLOR: Record<EscalationState, string> = {
  NO_OUTAGE: '#a8a29e',
  OK: '#10b981',
  CHECK_IN_MISSED: '#f59e0b',
  UNREACHABLE: '#f59e0b',
  UNREACHABLE_AREA_OUTAGE: '#38bdf8',
  CAREGIVER_HANDLING: '#818cf8',
  NEIGHBORS_NOTIFIED: '#ef4444',
  NEIGHBOR_EN_ROUTE: '#a78bfa',
  NEEDS_SUPPLIES: '#fb923c',
  EMERGENCY_911: '#dc2626',
}

export default function MapView({
  center,
  households,
  places,
  onSelect,
}: {
  center: { lat: number; lng: number }
  households: HouseholdModel[]
  places: Place[]
  onSelect?: (householdId: string) => void
}) {
  const [tileError, setTileError] = useState(false)
  return (
    <>
      {tileError && <p role="status" className="text-sm text-night-400">Map tiles unavailable. Use the priority list below.</p>}
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={15}
        scrollWheelZoom={false}
        className="h-72 w-full rounded-2xl"
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          eventHandlers={{ tileerror: () => setTileError(true), tileload: () => setTileError(false) }}
        />
        {places.map((p) => (
          <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={7} pathOptions={{ color: '#fbbf24', fillColor: '#1c1917', fillOpacity: 1, weight: 3 }}>
            <Tooltip>{p.name}</Tooltip>
          </CircleMarker>
        ))}
        {households.map((m) => {
          const big = m.esc.state !== 'OK' && m.esc.state !== 'NO_OUTAGE'
          return (
            <CircleMarker
              key={m.household.id}
              center={[m.household.coarse_lat, m.household.coarse_lng]}
              radius={big ? 11 : m.dependent ? 8 : 6}
              pathOptions={{ color: '#0c0a09', weight: 2, fillColor: COLOR[m.esc.state], fillOpacity: 0.95 }}
              eventHandlers={{ click: () => onSelect?.(m.household.id) }}
            >
              <Popup>
                <strong>{m.household.resident_name}</strong>
                <br />
                {STATE_LABELS[m.esc.state]}
                <br />
                <small>Approximate location (about 100 m)</small>
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>
    </>
  )
}
