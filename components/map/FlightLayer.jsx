'use client';
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';

const PLANE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="64" height="64"><path fill="#000000" d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`;

function loadPlaneImage() {
  return new Promise((resolve, reject) => {
    const img = new Image(64, 64);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PLANE_SVG)}`;
  });
}

function toGeoJSON(flights) {
  return {
    type: 'FeatureCollection',
    features: (flights || []).map(f => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [f.longitude, f.latitude],
      },
      properties: {
        icao24: f.icao24,
        callsign: f.callsign || '------',
        altitude: f.baro_altitude || 0,
        velocity: f.velocity || 0,
        heading: f.true_track || f.heading || 0,
        on_ground: f.on_ground || false,
        country: f.origin_country || 'Unknown',
        squawk: f.squawk || '0000',
        vert_rate: f.vertical_rate || 0,
        last_contact: f.last_contact || 0,
        color: f.on_ground ? '#FF3A5C' : f.baro_altitude > 10000 ? '#00D4FF' : f.baro_altitude > 5000 ? '#ffffff' : '#FFB800',
      },
    })),
  };
}

export function FlightLayer({ map, flights, onFlightClick }) {
  const layerAddedRef = useRef(false);
  const onFlightClickRef = useRef(onFlightClick);
  const flightsRef = useRef(flights);

  useEffect(() => {
    onFlightClickRef.current = onFlightClick;
  }, [onFlightClick]);

  useEffect(() => {
    flightsRef.current = flights;
  }, [flights]);

  // Setup SDF plane icon, source, layers, hover popup, and listeners once per map instance
  useEffect(() => {
    if (!map) return;

    let cancelled = false;
    let hoveredId = null;

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
      className: 'aerotrack-flight-popup',
    });

    const handleClick = (e) => {
      if (e.features && e.features[0]) {
        onFlightClickRef.current?.(e.features[0].properties);
      }
    };

    const handleMouseMove = (e) => {
      if (!e.features || !e.features[0]) return;
      const feature = e.features[0];
      const props = feature.properties;
      map.getCanvas().style.cursor = 'pointer';

      if (hoveredId !== props.icao24) {
        if (hoveredId) {
          try {
            map.setFeatureState({ source: 'flights', id: hoveredId }, { hover: false });
          } catch {}
        }
        hoveredId = props.icao24;
        if (hoveredId) {
          try {
            map.setFeatureState({ source: 'flights', id: hoveredId }, { hover: true });
          } catch {}
        }
      }

      const altM = Math.round(Number(props.altitude) || 0);
      const speedKts = Math.round((Number(props.velocity) || 0) * 1.94384);
      const hdg = Math.round(Number(props.heading) || 0);

      const popupEl = document.createElement('div');
      popupEl.style.cssText = "background:rgba(8,12,20,0.94);border:1px solid rgba(0,212,255,0.35);border-radius:6px;padding:6px 10px;color:#e6f1ff;font-family:'JetBrains Mono',monospace;font-size:11px;line-height:1.4;box-shadow:0 4px 16px rgba(0,212,255,0.2);";
      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'color:#00D4FF;font-weight:700;letter-spacing:0.06em;';
      titleEl.textContent = `✈ ${props.callsign}`;
      const metaEl = document.createElement('div');
      metaEl.style.cssText = 'color:#94a3b8;font-size:10px;';
      metaEl.textContent = `${altM.toLocaleString()}m · ${speedKts} kts · ${hdg}°`;
      popupEl.append(titleEl, metaEl);

      popup
        .setLngLat(feature.geometry.coordinates)
        .setDOMContent(popupEl)
        .addTo(map);
    };

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = '';
      if (hoveredId) {
        try {
          map.setFeatureState({ source: 'flights', id: hoveredId }, { hover: false });
        } catch {}
        hoveredId = null;
      }
      popup.remove();
    };

    const setupLayers = async () => {
      if (cancelled || layerAddedRef.current || !map.isStyleLoaded()) return;

      try {
        if (!map.hasImage('plane-icon')) {
          const img = await loadPlaneImage();
          if (cancelled) return;
          if (!map.hasImage('plane-icon')) {
            map.addImage('plane-icon', img, { sdf: true });
          }
        }

        if (!map.getSource('flights')) {
          map.addSource('flights', {
            type: 'geojson',
            data: toGeoJSON(flightsRef.current),
            promoteId: 'icao24',
          });

          map.addLayer({
            id: 'flight-glow',
            type: 'circle',
            source: 'flights',
            paint: {
              'circle-radius': [
                'case',
                ['boolean', ['feature-state', 'hover'], false],
                18,
                0,
              ],
              'circle-color': ['get', 'color'],
              'circle-opacity': [
                'case',
                ['boolean', ['feature-state', 'hover'], false],
                0.28,
                0,
              ],
              'circle-blur': 0.8,
            },
          });

          map.addLayer({
            id: 'flight-points',
            type: 'symbol',
            source: 'flights',
            layout: {
              'icon-image': 'plane-icon',
              'icon-size': [
                'interpolate',
                ['linear'],
                ['zoom'],
                1, 0.24,
                4, 0.38,
                8, 0.58,
                12, 0.78,
              ],
              'icon-rotate': ['get', 'heading'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            },
            paint: {
              'icon-color': ['get', 'color'],
              'icon-halo-color': 'rgba(0, 212, 255, 0.35)',
              'icon-halo-width': [
                'case',
                ['boolean', ['feature-state', 'hover'], false],
                2.5,
                0.5,
              ],
            },
          });

          map.addLayer({
            id: 'flight-labels',
            type: 'symbol',
            source: 'flights',
            minzoom: 6,
            layout: {
              'text-field': ['get', 'callsign'],
              'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
              'text-size': 10,
              'text-offset': [0, 1.4],
              'text-allow-overlap': false,
            },
            paint: {
              'text-color': '#ffffff',
              'text-halo-color': 'rgba(0,0,0,0.85)',
              'text-halo-width': 1.2,
            },
          });

          map.on('click', 'flight-points', handleClick);
          map.on('mousemove', 'flight-points', handleMouseMove);
          map.on('mouseleave', 'flight-points', handleMouseLeave);
          layerAddedRef.current = true;
        }
      } catch (err) {
        console.warn('FlightLayer error:', err);
      }
    };

    setupLayers();
    if (!layerAddedRef.current) {
      map.on('load', setupLayers);
      map.on('styledata', setupLayers);
    }

    return () => {
      cancelled = true;
      popup.remove();
      map.off('load', setupLayers);
      map.off('styledata', setupLayers);
      try {
        if (layerAddedRef.current && map && !map.isRemoved?.()) {
          map.off('click', 'flight-points', handleClick);
          map.off('mousemove', 'flight-points', handleMouseMove);
          map.off('mouseleave', 'flight-points', handleMouseLeave);
          if (map.getLayer('flight-labels')) map.removeLayer('flight-labels');
          if (map.getLayer('flight-points')) map.removeLayer('flight-points');
          if (map.getLayer('flight-glow')) map.removeLayer('flight-glow');
          if (map.getSource('flights')) map.removeSource('flights');
          if (map.hasImage('plane-icon')) map.removeImage('plane-icon');
          layerAddedRef.current = false;
        }
      } catch (err) {
        // Map may have been removed, ignore cleanup errors
      }
    };
  }, [map]);

  // Update GeoJSON data in-place on each poll/filter update without tearing down layers
  useEffect(() => {
    if (!map || !flights) return;
    try {
      const source = map.getSource('flights');
      if (source) {
        source.setData(toGeoJSON(flights));
      }
    } catch (err) {
      console.warn('FlightLayer update error:', err);
    }
  }, [map, flights]);

  return null;
}
