// Tap the map to set a household's location. The exact point is stored privately;
// only a rounded (~100 m) version is ever shown to others.

import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet'

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}

export default function LocationPicker({
  lat,
  lng,
  onPick,
}: {
  lat: number
  lng: number
  onPick: (lat: number, lng: number) => void
}) {
  return (
    <MapContainer center={[lat, lng]} zoom={15} className="h-56 w-full rounded-xl" scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <CircleMarker center={[lat, lng]} radius={9} pathOptions={{ color: '#fbbf24', fillColor: '#fbbf24', fillOpacity: 0.9 }} />
      <ClickHandler onPick={onPick} />
    </MapContainer>
  )
}
