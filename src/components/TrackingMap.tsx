import React, { useEffect, useState } from 'react';
import { APIProvider, AdvancedMarker, InfoWindow, Map, Pin, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { AlertCircle, Navigation, Store, Home, Bike } from 'lucide-react';
import { HARMOTI_CENTER } from '../lib/constants';

export interface TrackingMapProps {
  pickup?: { lat: number; lng: number; address?: string };
  dropoff?: { lat: number; lng: number; address?: string };
  rider?: { lat: number; lng: number; name?: string } | null;
  encodedPolyline?: string;
  height?: string;
}

function RoutePolyline({ encodedPolyline }: { encodedPolyline?: string }) {
  const map = useMap();
  const geometryLib = useMapsLibrary('geometry');

  useEffect(() => {
    if (!map || !geometryLib || !encodedPolyline) return;
    try {
      const path = geometryLib.encoding.decodePath(encodedPolyline);
      const line = new google.maps.Polyline({
        path,
        map,
        strokeColor: '#159447',
        strokeWeight: 5,
        strokeOpacity: 0.9,
      });
      return () => line.setMap(null);
    } catch {
      return undefined;
    }
  }, [map, geometryLib, encodedPolyline]);

  return null;
}

function StraightDashLine({
  pickup,
  rider,
  dropoff,
  hasEncoded,
}: {
  pickup: { lat: number; lng: number };
  rider?: { lat: number; lng: number } | null;
  dropoff: { lat: number; lng: number };
  hasEncoded: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map || hasEncoded) return;
    const path = rider ? [pickup, rider, dropoff] : [pickup, dropoff];
    const line = new google.maps.Polyline({
      path,
      map,
      strokeColor: '#159447',
      strokeOpacity: 0.75,
      strokeWeight: 4,
    });
    return () => line.setMap(null);
  }, [map, pickup, rider, dropoff, hasEncoded]);
  return null;
}

export function TrackingMap({
  pickup = { ...HARMOTI_CENTER, address: 'GHARTAK Harmoti Hub' },
  dropoff,
  rider,
  encodedPolyline,
  height = '340px',
}: TrackingMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';
  const [authError, setAuthError] = useState<string | null>(null);
  const [selectedPin, setSelectedPin] = useState<'pickup' | 'dropoff' | 'rider' | null>(null);

  useEffect(() => {
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
      setAuthError('Google Maps authentication failed. Please check API key restrictions and domain settings.');
    };
  }, []);

  if (!apiKey || authError) {
    return (
      <div
        role="alert"
        style={{ height }}
        className="w-full rounded-2xl border border-[#F3DC7A] bg-[#FFFDF0] p-5 flex flex-col items-center justify-center text-center gap-2"
      >
        <AlertCircle className="h-7 w-7 text-[#92400E]" />
        <p className="font-semibold text-[#202020] text-sm">
          {authError || 'Google Maps key is not configured for this environment.'}
        </p>
        <p className="text-xs text-[#5C635F] max-w-md">
          Live coordinates — Hub: {pickup.lat.toFixed(4)}, {pickup.lng.toFixed(4)}
          {rider ? ` · Rider: ${rider.lat.toFixed(4)}, ${rider.lng.toFixed(4)}` : ''}
          {dropoff ? ` · Dropoff: ${dropoff.lat.toFixed(4)}, ${dropoff.lng.toFixed(4)}` : ''}
        </p>
      </div>
    );
  }

  const center = rider || dropoff || pickup;
  const resolvedDropoff = dropoff || pickup;

  return (
    <APIProvider apiKey={apiKey}>
      <div className="relative w-full overflow-hidden rounded-2xl border border-[#E4E9E6] shadow-xs" style={{ height }}>
        <Map
          defaultCenter={{ lat: center.lat, lng: center.lng }}
          defaultZoom={14}
          mapId={mapId}
          internalUsageAttributionIds={['gmp_git_agentskills_v1']}
          gestureHandling="greedy"
          disableDefaultUI={false}
          style={{ width: '100%', height: '100%' }}
        >
          <RoutePolyline encodedPolyline={encodedPolyline} />
          <StraightDashLine
            pickup={{ lat: pickup.lat, lng: pickup.lng }}
            rider={rider ? { lat: rider.lat, lng: rider.lng } : null}
            dropoff={{ lat: resolvedDropoff.lat, lng: resolvedDropoff.lng }}
            hasEncoded={Boolean(encodedPolyline)}
          />

          <AdvancedMarker
            position={{ lat: pickup.lat, lng: pickup.lng }}
            title="Local Grocery Shop Pickup"
            onClick={() => setSelectedPin('pickup')}
          >
            <Pin background="#087333" borderColor="#FFFFFF" glyphColor="#FFD600">
              <Store className="h-3.5 w-3.5" />
            </Pin>
          </AdvancedMarker>

          {dropoff && (
            <AdvancedMarker
              position={{ lat: dropoff.lat, lng: dropoff.lng }}
              title="Delivery Address"
              onClick={() => setSelectedPin('dropoff')}
            >
              <Pin background="#FFD600" borderColor="#202020" glyphColor="#202020">
                <Home className="h-3.5 w-3.5" />
              </Pin>
            </AdvancedMarker>
          )}

          {rider && (
            <AdvancedMarker
              position={{ lat: rider.lat, lng: rider.lng }}
              title={rider.name || 'Delivery Partner'}
              onClick={() => setSelectedPin('rider')}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#159447] text-[#FFD600] ring-4 ring-[#159447]/30 shadow-lg">
                <Bike className="h-5 w-5" />
              </div>
            </AdvancedMarker>
          )}

          {selectedPin === 'pickup' && (
            <InfoWindow position={{ lat: pickup.lat, lng: pickup.lng }} onCloseClick={() => setSelectedPin(null)}>
              <div className="text-xs max-w-[200px]">
                <div className="font-bold text-[#087333]">Local Grocery Shop Pickup</div>
                <div className="text-[#5C635F] mt-0.5">{pickup.address || 'Pathali Pahar – Bandardewa – Harmoti'}</div>
              </div>
            </InfoWindow>
          )}
          {selectedPin === 'dropoff' && dropoff && (
            <InfoWindow position={{ lat: dropoff.lat, lng: dropoff.lng }} onCloseClick={() => setSelectedPin(null)}>
              <div className="text-xs max-w-[200px]">
                <div className="font-bold text-[#202020]">Customer Location</div>
                <div className="text-[#5C635F] mt-0.5">{dropoff.address}</div>
              </div>
            </InfoWindow>
          )}
          {selectedPin === 'rider' && rider && (
            <InfoWindow position={{ lat: rider.lat, lng: rider.lng }} onCloseClick={() => setSelectedPin(null)}>
              <div className="text-xs">
                <div className="font-bold text-[#159447] flex items-center gap-1">
                  <Navigation className="h-3 w-3" /> {rider.name || 'Delivery Partner'}
                </div>
                <div className="text-[#5C635F] mt-0.5">Live location active</div>
              </div>
            </InfoWindow>
          )}
        </Map>
      </div>
    </APIProvider>
  );
}
