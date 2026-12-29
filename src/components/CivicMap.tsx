import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { ComplaintItem, GeographicZone } from '../types/civic.ts';
import { ISSUE_CATEGORY_LABELS, STATUS_LABELS } from '../types/civic.ts';
import { severityHex } from '../lib/formatters.ts';

interface CivicMapProps {
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  complaints?: ComplaintItem[];
  zones?: GeographicZone[];
  showZones?: boolean;
  showHeatmap?: boolean;
  interactivePicker?: boolean;
  pickedLocation?: [number, number] | null;
  onPickLocation?: (lat: number, lng: number) => void;
  onSelectComplaint?: (complaint: ComplaintItem) => void;
}

export function CivicMap({
  center = [26.854, 80.955],
  zoom = 12,
  heightClass = 'h-[460px]',
  complaints = [],
  zones = [],
  showZones = true,
  showHeatmap = false,
  interactivePicker = false,
  pickedLocation = null,
  onPickLocation,
  onSelectComplaint,
}: CivicMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (interactivePicker && onPickLocation) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickLocation(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });
    }

    // Ensure tiles render cleanly when inside dynamic tabs/modals
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickerMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (showZones) {
      zones.forEach((zone) => {
        const color = severityHex(zone.riskLevel);
        const circle = L.circle([zone.centerLat, zone.centerLng], {
          radius: zone.radiusMeters,
          color,
          weight: 1.5,
          opacity: 0.75,
          fillColor: color,
          fillOpacity: showHeatmap ? 0.34 : 0.14,
          dashArray: zone.riskLevel === 'critical' ? undefined : '5 5',
        });

        const popupEl = document.createElement('div');
        popupEl.style.fontSize = '12px';
        popupEl.style.lineHeight = '1.45';
        popupEl.innerHTML = '';

        const title = document.createElement('div');
        title.style.fontWeight = '700';
        title.textContent = zone.name;

        const meta = document.createElement('div');
        meta.style.color = '#475569';
        meta.style.marginTop = '2px';
        meta.textContent = `Risk ${zone.riskScore}/100 · ${zone.riskLevel.toUpperCase()} · ${ISSUE_CATEGORY_LABELS[zone.primaryCategory] ?? zone.primaryCategory}`;

        const stats = document.createElement('div');
        stats.style.marginTop = '4px';
        stats.textContent = `${zone.historicalCount} historical · ${zone.recentCount30d} in last 30d`;

        const action = document.createElement('div');
        action.style.marginTop = '4px';
        action.style.color = '#0F766E';
        action.textContent = zone.recommendedAction;

        popupEl.append(title, meta, stats, action);
        circle.bindPopup(popupEl);
        circle.addTo(group);
      });
    }

    if (showHeatmap) {
      complaints.forEach((c) => {
        const color = severityHex(c.severity);
        L.circle([c.latitude, c.longitude], {
          radius: c.severity === 'critical' ? 420 : c.severity === 'high' ? 320 : 220,
          color: 'transparent',
          fillColor: color,
          fillOpacity: 0.22,
          interactive: false,
        }).addTo(group);
      });
    }

    complaints.forEach((c) => {
      const color = severityHex(c.priorityTier || c.severity);
      const marker = L.circleMarker([c.latitude, c.longitude], {
        radius: c.priorityTier === 'critical' ? 9 : c.priorityTier === 'high' ? 7.5 : 6,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const popupEl = document.createElement('div');
      popupEl.style.fontSize = '12px';
      popupEl.style.maxWidth = '240px';
      popupEl.style.lineHeight = '1.45';

      const idEl = document.createElement('div');
      idEl.style.fontWeight = '700';
      idEl.style.color = '#14243A';
      idEl.textContent = `${c.complaintNumber} · ${c.priorityTier.toUpperCase()} (${c.priorityScore})`;

      const titleEl = document.createElement('div');
      titleEl.style.marginTop = '3px';
      titleEl.style.fontWeight = '600';
      titleEl.textContent = c.title;

      const metaEl = document.createElement('div');
      metaEl.style.marginTop = '3px';
      metaEl.style.color = '#475569';
      metaEl.textContent = `${ISSUE_CATEGORY_LABELS[c.category] ?? c.category} · ${STATUS_LABELS[c.status] ?? c.status}`;

      const wardEl = document.createElement('div');
      wardEl.style.marginTop = '2px';
      wardEl.style.color = '#64748B';
      wardEl.textContent = c.wardName || c.address;

      popupEl.append(idEl, titleEl, metaEl, wardEl);

      if (onSelectComplaint) {
        const btn = document.createElement('button');
        btn.textContent = 'Inspect record';
        btn.style.marginTop = '8px';
        btn.style.padding = '4px 10px';
        btn.style.fontSize = '11px';
        btn.style.fontWeight = '600';
        btn.style.background = '#14243A';
        btn.style.color = '#ffffff';
        btn.style.borderRadius = '4px';
        btn.style.border = 'none';
        btn.style.cursor = 'pointer';
        btn.onclick = () => onSelectComplaint(c);
        popupEl.append(btn);
      }

      marker.bindPopup(popupEl);
      marker.addTo(group);
    });
  }, [complaints, zones, showZones, showHeatmap, onSelectComplaint]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !interactivePicker) return;

    if (pickedLocation) {
      const pinIcon = L.divIcon({
        className: 'nnx-picker-pin',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,0.35);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      if (pickerMarkerRef.current) {
        pickerMarkerRef.current.setLatLng(pickedLocation);
      } else {
        pickerMarkerRef.current = L.marker(pickedLocation, { icon: pinIcon }).addTo(map);
      }
      map.panTo(pickedLocation, { animate: true });
    }
  }, [pickedLocation, interactivePicker]);

  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> High
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Medium
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Low
          </span>
        </div>
        <span>OpenStreetMap · Demonstration coordinates (Lucknow, UP)</span>
      </div>
    </div>
  );
}
