import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker } from 'react-leaflet';
import L from 'leaflet';

// Fix default Leaflet marker icon paths in Vite
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

export interface MapStop {
  id: string;
  stop_name: string;
  stop_order: number;
  pickup_time: string;
  latitude: number;
  longitude: number;
}

export interface LiveBusMarker {
  busId: string;
  busNumber: string;
  routeCode?: string;
  status: string;
  latitude: number;
  longitude: number;
  speedKmh?: number;
  etaMinutes?: number;
  recordedAt: string;
}

interface BusMapProps {
  stops?: MapStop[];
  liveBuses?: LiveBusMarker[];
  heightClass?: string;
}

const RATHINAM_CAMPUS: [number, number] = [10.9333, 76.9792];

export function BusMap({ stops = [], liveBuses = [], heightClass = 'h-80' }: BusMapProps) {
  const center: [number, number] =
    liveBuses.length > 0
      ? [liveBuses[0].latitude, liveBuses[0].longitude]
      : stops.length > 0
      ? [stops[0].latitude, stops[0].longitude]
      : RATHINAM_CAMPUS;

  const polylinePositions: [number, number][] = stops.map((s) => [s.latitude, s.longitude]);

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}>
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Campus Marker */}
        <CircleMarker
          center={RATHINAM_CAMPUS}
          radius={10}
          pathOptions={{ color: '#0f2042', fillColor: '#0284c7', fillOpacity: 0.9 }}
        >
          <Popup>
            <div className="text-xs">
              <p className="font-bold text-navy-900">Rathinam Technical Campus</p>
              <p className="text-slate-600">Eachanari, Coimbatore</p>
            </div>
          </Popup>
        </CircleMarker>

        {/* Route Polyline */}
        {polylinePositions.length > 1 && (
          <Polyline positions={polylinePositions} pathOptions={{ color: '#0284c7', weight: 4, opacity: 0.75 }} />
        )}

        {/* Route Stops */}
        {stops.map((stop) => (
          <CircleMarker
            key={stop.id}
            center={[stop.latitude, stop.longitude]}
            radius={6}
            pathOptions={{ color: '#1f3a6d', fillColor: '#ffffff', fillOpacity: 1, weight: 2 }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-semibold text-navy-900">
                  Stop #{stop.stop_order}: {stop.stop_name}
                </p>
                <p className="text-slate-600">Pickup: {stop.pickup_time}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {/* Live Bus Markers */}
        {liveBuses.map((bus) => (
          <Marker key={bus.busId} position={[bus.latitude, bus.longitude]}>
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold text-navy-900">
                  Bus {bus.busNumber} {bus.routeCode ? `(${bus.routeCode})` : ''}
                </p>
                <p className="capitalize text-slate-700">Status: {bus.status.replace('_', ' ')}</p>
                {bus.speedKmh !== undefined && <p>Speed: {bus.speedKmh} km/h</p>}
                {bus.etaMinutes !== undefined && <p>ETA: {bus.etaMinutes} mins</p>}
                <p className="text-[11px] text-slate-500">
                  Updated: {new Date(bus.recordedAt).toLocaleTimeString()}
                </p>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
