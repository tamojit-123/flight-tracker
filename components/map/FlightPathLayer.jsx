'use client';
import { useEffect, useRef } from 'react';

export function FlightPathLayer({ map, positionHistory = [] }) {
  const layerAddedRef = useRef(false);

  useEffect(() => {
    if (!map || !positionHistory || positionHistory.length < 2) return;

    const coordinates = positionHistory.map(p => [p.longitude, p.latitude]);

    const geojson = {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates,
      },
      properties: {},
    };

    const upsertPath = () => {
      if (!map.isStyleLoaded()) return;
      try {
        if (map.getSource('flight-path')) {
          map.getSource('flight-path').setData(geojson);
        } else if (!layerAddedRef.current) {
          map.addSource('flight-path', {
            type: 'geojson',
            lineMetrics: true,
            data: geojson,
          });

          map.addLayer({
            id: 'flight-path-line',
            type: 'line',
            source: 'flight-path',
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-gradient': [
                'interpolate',
                ['linear'],
                ['line-progress'],
                0, '#FF3A5C',
                0.5, '#FFB800',
                1, '#00D4FF',
              ],
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                2, 2,
                6, 3,
                10, 4,
              ],
              'line-opacity': 0.85,
            },
          });

          layerAddedRef.current = true;
        }
      } catch (err) {
        console.warn('FlightPathLayer error:', err);
      }
    };

    upsertPath();
    if (!layerAddedRef.current) {
      map.on('load', upsertPath);
      map.on('styledata', upsertPath);
    }

    return () => {
      map.off('load', upsertPath);
      map.off('styledata', upsertPath);
    };
  }, [map, positionHistory]);

  useEffect(() => {
    return () => {
      try {
        if (layerAddedRef.current && map && !map.isRemoved?.()) {
          if (map.getLayer('flight-path-line')) map.removeLayer('flight-path-line');
          if (map.getSource('flight-path')) map.removeSource('flight-path');
          layerAddedRef.current = false;
        }
      } catch {
        // Ignore cleanup errors if map is already destroyed
      }
    };
  }, [map]);

  return null;
}
