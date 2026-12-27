import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { MapFacility, MatchResponse } from '../types';

interface KeralaMapProps {
  facilities: MapFacility[];
  matchData: MatchResponse | null;
  selectedFacilityId: number | null;
  onSelectFacility: (facilityId: number) => void;
}

const LEG_HEX = ['#e11d48', '#f59e0b', '#0891b2', '#0d9488', '#475569'];

export const KeralaMap: React.FC<KeralaMapProps> = ({
  facilities,
  matchData,
  selectedFacilityId,
  onSelectFacility,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [10.15, 76.25],
      zoom: 7,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const timer = setTimeout(() => map.invalidateSize(), 200);
    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const matchedIds = new Set((matchData?.matches || []).map((m) => m.facility_id));
    const rescueLegMap = new Map<number, { legNumber: number; tonnes: number; color: string }>();
    matchData?.rescue_match?.legs.forEach((leg, idx) => {
      rescueLegMap.set(leg.facility_id, {
        legNumber: leg.leg_number,
        tonnes: leg.allocated_tonnes,
        color: LEG_HEX[idx % LEG_HEX.length],
      });
    });

    const boundsPoints: L.LatLngExpression[] = [];

    // Draw origin marker
    if (matchData?.query.origin) {
      const origin = matchData.query.origin;
      const originIcon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0f172a;border:3px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,.4);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker([origin.lat, origin.lng], { icon: originIcon })
        .bindPopup(
          `<div style="padding:10px 12px;font-size:12px;">
            <div style="font-weight:700;color:#0f172a;">Origin: ${origin.name}</div>
            <div style="color:#64748b;margin-top:2px;">${matchData.query.quantity_tonnes}t ${matchData.query.commodity_profile.name}</div>
          </div>`,
        )
        .addTo(layer);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    // Draw dashed Rescue Match polylines from origin to each split leg
    if (matchData?.rescue_match?.legs?.length) {
      matchData.rescue_match.legs.forEach((leg, idx) => {
        const color = LEG_HEX[idx % LEG_HEX.length];
        L.polyline(
          [
            [leg.origin_lat, leg.origin_lng],
            [leg.lat, leg.lng],
          ],
          {
            color,
            weight: 3.5,
            opacity: 0.9,
            dashArray: '8, 7',
            lineCap: 'round',
          },
        )
          .bindTooltip(
            `Leg ${leg.leg_number}: ${leg.allocated_tonnes}t → ${leg.facility_name} (${leg.distance_km} km)`,
            { sticky: true },
          )
          .addTo(layer);
        boundsPoints.push([leg.lat, leg.lng]);
      });
    }

    // Draw facility markers color-coded by availability / match status
    facilities.forEach((fac) => {
      const rescueLeg = rescueLegMap.get(fac.id);
      const isMatch = matchedIds.has(fac.id);
      const isSelected = selectedFacilityId === fac.id;

      let bg = '#10b981'; // emerald = plenty free
      if (fac.utilization_pct >= 55) bg = '#ef4444';
      else if (fac.utilization_pct >= 30) bg = '#f59e0b';
      if (isMatch) bg = '#0f766e';
      if (rescueLeg) bg = rescueLeg.color;

      const size = rescueLeg ? 28 : isSelected ? 26 : isMatch ? 22 : 16;
      const pulseClass = rescueLeg ? 'marker-rescue-pulse' : '';
      const label = rescueLeg ? String(rescueLeg.legNumber) : '';

      const icon = L.divIcon({
        className: '',
        html: `<div class="${pulseClass}" style="
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:${bg};
          border:${isSelected ? '3px solid #0f172a' : '2.5px solid #ffffff'};
          color:#fff;
          font-size:11px;
          font-weight:800;
          display:flex;
          align-items:center;
          justify-content:center;
          box-shadow:0 3px 10px rgba(15,23,42,.28);
          transition:transform .15s;
        ">${label}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const popupHtml = `
        <div style="padding:11px 13px;min-width:210px;font-size:12px;">
          <div style="font-weight:800;color:#0f172a;">${fac.name}</div>
          <div style="color:#64748b;font-size:11px;margin-top:2px;">${fac.town}, ${fac.district} · ${fac.zones.length} zone(s)</div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;padding-top:7px;border-top:1px solid #e2e8f0;font-family:monospace;">
            <span style="color:#047857;font-weight:700;">${fac.available_tonnes}t free</span>
            <span style="color:#64748b;">/ ${fac.total_capacity_tonnes}t</span>
          </div>
          ${
            rescueLeg
              ? `<div style="margin-top:6px;background:#fff1f2;color:#be123c;padding:4px 7px;border-radius:6px;font-weight:700;font-size:11px;">Rescue Leg #${rescueLeg.legNumber}: ${rescueLeg.tonnes}t assigned</div>`
              : ''
          }
          <div style="margin-top:6px;font-size:10px;color:#94a3b8;">🔒 ${fac.operator_name} · ${fac.operator_phone}</div>
        </div>
      `;

      const marker = L.marker([fac.lat, fac.lng], { icon })
        .bindPopup(popupHtml)
        .on('click', () => onSelectFacility(fac.id))
        .addTo(layer);

      if (isSelected) {
        marker.openPopup();
      }
      if (isMatch && !rescueLeg) {
        boundsPoints.push([fac.lat, fac.lng]);
      }
    });

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [48, 48], maxZoom: 10 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 9);
    }
  }, [facilities, matchData, selectedFacilityId, onSelectFacility]);

  return (
    <div className="surface-card overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2.5">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Kerala Cold-Storage Map
          </h3>
          <p className="text-[11px] text-slate-500">
            {facilities.length} facilities · Masked contacts · Live dashed Rescue Match routes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-slate-600">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            High free
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Moderate
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-700" />
            Matched
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
            Rescue Leg
          </span>
        </div>
      </div>
      <div ref={containerRef} id="kerala-leaflet-map" className="h-[460px] w-full lg:h-[580px]" />
    </div>
  );
};
